import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";
import { WorkflowEngine } from "../../../runtime/workflow-engine/workflow-engine";
import { D1WorkflowStore } from "../../../services/workflow-history/repository";
import { D1EscalationRepository } from "../../../services/security/d1-escalation-repository";
import { runEscalationWorker } from "../../../services/security/escalation-worker";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
async function request(path: string, method = "GET", body?: unknown, token = "synthetic-test-token", config: Env = bindings) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  }), config, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
async function create(name = "Scouting report") {
  const response = await request("/api/workflows/create", "POST", { name, module: "max-sport", workflow: "report-generation" });
  expect(response.status).toBe(201);
  return await response.json() as { workflowId: string };
}
describe("persistent workflow history and access", () => {
  it("records denied requests with verified identities and protects security data", async () => {
    expect((await request("/api/workflows/history", "GET", undefined, "")).status).toBe(401);
    expect((await request("/api/workflows/requeue/wf-unknown", "POST", undefined, "synthetic-operator-token")).status).toBe(403);
    expect((await request("/api/workflows/security", "GET", undefined, "synthetic-operator-token")).status).toBe(403);
    expect((await request("/api/workflows/history", "GET", undefined, "portal-os1-governor")).status).toBe(401);
    const audit = await bindings.DB.prepare("SELECT user_id,role,resource,reason FROM authorization_audit ORDER BY rowid").all();
    expect(audit.results).toEqual(expect.arrayContaining([
      expect.objectContaining({ user_id: null, resource: "workflow.history.read", reason: "authentication_required" }),
      expect.objectContaining({ user_id: "operator", role: "Operator", resource: "workflow.requeue", reason: "insufficient_permissions" }),
    ]));
    const response = await request("/api/workflows/security");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ lastDay: expect.any(Number), events: expect.any(Array) });
  });
  it("aggregates threshold alerts during their cooldown", async () => {
    for (let i = 0; i < 13; i++) expect((await request("/api/workflows/history", "GET", undefined, "synthetic-operator-token")).status).toBe(403);
    const alerts = await bindings.DB.prepare("SELECT severity,count,event_count FROM security_alerts WHERE category='authorization_failures'").all<{ severity: string; count: number; event_count: number }>();
    const warning = alerts.results.filter((alert) => alert.severity === "warning");
    expect(warning).toHaveLength(1);
    expect(warning[0]!.count).toBeGreaterThan(1);
    expect(warning[0]!.event_count).toBeGreaterThanOrEqual(10);
  });
  it("persists a Governor escalation exactly once, with an audit event", async () => {
    const repository = new D1EscalationRepository(bindings.DB);
    const policies = { authorization_failures: { escalateAfterMinutes: 0 } };
    const runs = await Promise.all([runEscalationWorker(repository, policies), runEscalationWorker(repository, policies)]);
    expect(runs.reduce((sum, run) => sum + run.created, 0)).toBe(1);
    expect(runs.reduce((sum, run) => sum + run.errors, 0)).toBe(0);
    const escalations = await bindings.DB.prepare("SELECT alert_id,policy_id FROM security_escalations").all();
    expect(escalations.results).toHaveLength(1);
    const audit = await bindings.DB.prepare("SELECT id FROM security_audit WHERE event_type='alert_escalated'").all();
    expect(audit.results).toHaveLength(1);
    expect((await request("/api/security/escalations", "GET", undefined, "synthetic-operator-token")).status).toBe(403);
    expect((await request("/api/security/escalations")).status).toBe(200);
  });
  it("enforces Governor alert lifecycle and audits changes", async () => {
    const alert = await bindings.DB.prepare("SELECT id FROM security_alerts WHERE category='authorization_failures' AND severity='warning'").first<{ id: string }>();
    expect(alert).toBeTruthy();
    const base = `/api/security/alerts/${alert!.id}`;
    expect((await request(`${base}/acknowledge`, "POST", { assignedTo: "governor", notes: "Starting investigation" }, "synthetic-operator-token")).status).toBe(403);
    expect((await request(`${base}/resolve`, "POST", { resolutionNotes: "Closed" })).status).toBe(409);
    expect((await request(`${base}/acknowledge`, "POST", { assignedTo: "governor", notes: "Starting investigation" })).status).toBe(200);
    expect((await request(`${base}/investigate`, "POST", {})).status).toBe(200);
    expect((await request(`${base}/resolve`, "POST", {})).status).toBe(400);
    expect((await request(`${base}/resolve`, "POST", { resolutionNotes: "Reviewed" })).status).toBe(200);
    expect((await request(`${base}/archive`, "POST", {})).status).toBe(200);
    const alertDetail = await (await request(base)).json() as { status: string; acknowledgedAt: string; resolvedAt: string; archivedAt: string };
    expect(alertDetail).toMatchObject({ status: "archived", acknowledgedAt: expect.any(String), resolvedAt: expect.any(String), archivedAt: expect.any(String) });
    expect((await request(`${base}/acknowledge`, "POST", {})).status).toBe(409);
    const updates = await bindings.DB.prepare("SELECT details FROM security_audit WHERE event_type='alert_update'").all<{ details: string }>();
    expect(updates.results.map((entry) => JSON.parse(entry.details).status)).toEqual(["acknowledged", "investigating", "resolved", "archived"]);
  });
  it("filters and exports Governor-only audit events with safe CSV", async () => {
    expect((await request("/api/security/audit", "GET", undefined, "synthetic-operator-token")).status).toBe(403);
    await bindings.DB.prepare("INSERT INTO security_audit(id,event_type,actor,role,resource,details,created_at) VALUES(?,?,?,?,?,?,?)")
      .bind("csv-fixture", "auth_failure", "=SUM(1,1)", "Operator", "session", "example", new Date().toISOString()).run();
    const filtered = await (await request("/api/security/audit?eventType=auth_failure&actor=%3DSUM%281%2C1%29")).json() as { items: { id: string }[] };
    expect(filtered.items.map((item) => item.id)).toEqual(["csv-fixture"]);
    const csv = await request("/api/security/export?format=csv&eventType=auth_failure&actor=%3DSUM%281%2C1%29");
    expect(csv.status).toBe(200);
    expect(await csv.text()).toContain(`"'=SUM(1,1)"`);
    expect((await request("/api/security/export?format=csv", "GET", undefined, "synthetic-operator-token")).status).toBe(403);
  });
  it("records creation and valid transitions atomically and rejects invalid requeue", async () => {
    const { workflowId: id } = await create();
    expect((await request(`/api/workflows/requeue/${id}`, "POST", {})).status).toBe(400);
    expect((await request(`/api/workflows/requeue/${id}`, "POST", { reason: "dependency recovered" })).status).toBe(409);
    expect((await request(`/api/workflows/queue/${id}`, "POST")).status).toBe(200);
    expect((await request(`/api/workflows/cancel/${id}`, "POST")).status).toBe(200);
    expect((await request(`/api/workflows/archive/${id}`, "POST")).status).toBe(200);
    expect((await request(`/api/workflows/requeue/${id}`, "POST", { reason: "dependency recovered" })).status).toBe(409);
    const detail = await (await request(`/api/workflows/history/${id}`)).json() as { transitions: { previousStatus: string | null; newStatus: string; actor: string }[] };
    expect(detail.transitions.map(({ previousStatus, newStatus }) => [previousStatus, newStatus])).toEqual([[null, "draft"], ["draft", "queued"], ["queued", "cancelled"], ["cancelled", "archived"]]);
    expect(detail.transitions.every((event) => event.actor === "governor")).toBe(true);
  });
  it("requeues failed workflows once and retains the failed attempt", async () => {
    const { workflowId: id } = await create();
    const engine = new WorkflowEngine(new D1WorkflowStore(bindings.DB, "governor"));
    await engine.update(id, { status: "queued" });
    await engine.update(id, { status: "running", progress: 35 });
    await engine.update(id, { status: "failed" });
    const pair = await Promise.all([request(`/api/workflows/requeue/${id}`, "POST", { reason: "dependency recovered" }), request(`/api/workflows/requeue/${id}`, "POST", { reason: "dependency recovered" })]);
    expect(pair.map((item) => item.status).sort()).toEqual([200, 409]);
    const detail = await (await request(`/api/workflows/history/${id}`)).json() as { workflow: { status: string; progress: number; failedAttempts: unknown[] }; transitions: { previousStatus: string; newStatus: string }[] };
    expect(detail.workflow).toMatchObject({ status: "queued", progress: 0, failedAttempts: [expect.objectContaining({ progress: 35 })] });
    expect(detail.transitions.filter((event) => event.previousStatus === "failed" && event.newStatus === "queued")).toHaveLength(1);
    expect(detail.transitions.find((event) => event.previousStatus === "failed")).toMatchObject({ metadata: { reason: "dependency recovered" } });
    const history = await (await request("/api/workflows/history?page=1&pageSize=100")).json() as { items: { workflowId: string }[] };
    expect(history.items.some((item) => item.workflowId === id)).toBe(true);
  });
  it("supports signed cursors without duplicates and rejects tampering or missing signing configuration", async () => {
    const engine = new WorkflowEngine(new D1WorkflowStore(bindings.DB, "governor"));
    const createdAt = new Date(Date.now() - 1000).toISOString();
    for (let i = 0; i < 4; i++) {
      const id = `cursor-fixture-${i}`;
      await engine.register({ workflowId: id, name: id, module: "max-sport", status: "draft", progress: 0, assignedIcvs: [], steps: [], createdAt, createdBy: "governor", correlationId: id });
      await engine.update(id, { status: "queued" });
      await engine.update(id, { status: "cancelled" });
    }
    const first = await (await request("/api/workflows/history?limit=2&status=cancelled")).json() as { items: { workflowId: string }[]; nextCursor: string };
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();
    const second = await (await request(`/api/workflows/history?limit=2&status=cancelled&cursor=${encodeURIComponent(first.nextCursor)}`)).json() as { items: { workflowId: string }[] };
    expect(second.items).toHaveLength(2);
    expect(new Set([...first.items, ...second.items].map((item) => item.workflowId)).size).toBe(4);
    expect((await request(`/api/workflows/history?cursor=${encodeURIComponent(first.nextCursor)}&status=failed`)).status).toBe(400);
    expect((await request(`/api/workflows/history?cursor=${encodeURIComponent(first.nextCursor.slice(0, -1) + "!")}&status=cancelled`)).status).toBe(400);
    const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const encoder = new TextEncoder();
    const payload = b64(encoder.encode(JSON.stringify({ createdAt: new Date(Date.now() + 3600000).toISOString(), id: "cursor-fixture-0", status: "cancelled", module: null })));
    const key = await crypto.subtle.importKey("raw", encoder.encode(bindings.WORKFLOW_CURSOR_SIGNING_KEY!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const signature = b64(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload))));
    expect((await request(`/api/workflows/history?cursor=${payload}.${signature}&status=cancelled`)).status).toBe(400);
    const noSecret = { ...bindings, WORKFLOW_CURSOR_SIGNING_KEY: undefined };
    expect((await request("/api/workflows/history?limit=1&status=cancelled", "GET", undefined, "synthetic-test-token", noSecret)).status).toBe(503);
    expect((await request("/api/workflows/history?page=1&pageSize=1", "GET", undefined, "synthetic-test-token", noSecret)).status).toBe(200);
    const capped = await (await request("/api/workflows/history?limit=999")).json() as { pageSize: number; items: unknown[] };
    expect(capped.pageSize).toBe(100);
    expect(capped.items.length).toBeLessThanOrEqual(100);
    const audit = await request("/api/security/audit?limit=101");
    expect(audit.status).toBe(200);
    expect(((await audit.json()) as { items: unknown[] }).items.length).toBeLessThanOrEqual(100);
  });
});
