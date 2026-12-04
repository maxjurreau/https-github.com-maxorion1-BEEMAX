import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import { sha256 } from "../src/access";
import type { Env } from "../src/types";
import { WorkflowEngine } from "../../../runtime/workflow-engine/workflow-engine";
import { D1WorkflowStore } from "../../../services/workflow-history/repository";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const model = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
let config: Env;
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  const entries = await Promise.all(["Architect", "Executive", "Researcher", "Guest"].map(async (role) => ({ id: role.toLowerCase(), role, tokenSha256: await sha256(`synthetic-${role}`) })));
  config = { ...bindings, STAFF_CREDENTIALS: JSON.stringify(entries), BEEMAX_MAX_BILLED_USD: "0.00", BEEMAX_DAILY_FREE_NEURON_LIMIT: "9000", BEEMAX_REASONING_MODEL: model,
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), CLOUDFLARE_API_TOKEN: "synthetic-ai-token" };
});
afterEach(() => vi.restoreAllMocks());
async function call(path: string, method = "GET", body?: unknown, token = "synthetic-test-token") {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test/api${path}`, { method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), "Content-Type": "application/json" },
    ...(body !== undefined && { body: JSON.stringify(body) }) }), config, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
const data = async (r: Response) => await r.json() as Record<string, any>;
describe("single supervised research workflow", () => {
  it("authenticates and authorizes new operations without changing existing creation", async () => {
    expect((await call("/registry/icvs", "GET", undefined, "")).status).toBe(401);
    expect((await call("/workflows", "GET", undefined, "synthetic-Researcher")).status).toBe(200);
    expect((await call("/workflows", "GET", undefined, "synthetic-Guest")).status).toBe(200);
    expect((await call("/icvs", "GET", undefined, "synthetic-Guest")).status).toBe(503);
    expect((await call("/products", "GET", undefined, "synthetic-Guest")).status).toBe(403);
    expect((await call("/products", "GET", undefined, "synthetic-Executive")).status).toBe(403);
    expect((await call("/registries", "GET", undefined, "synthetic-Architect")).status).toBe(200);
    expect((await call("/workflows/history", "GET", undefined, "synthetic-Researcher")).status).toBe(403);
    expect((await call("/security/metrics", "GET", undefined, "synthetic-Executive")).status).toBe(403);
    expect((await call("/registry/icvs", "POST", { name: "Research", role: "research", domain: "max-sport" }, "synthetic-Researcher")).status).toBe(403);
    expect((await call("/workflows", "POST", { name: "Research", type: "research", module: "max-sport", requestedBy: "governor" }, "synthetic-Executive")).status).toBe(403);
    const old = await call("/workflows", "POST", { name: "Scouting", module: "max-sport", workflow: "report-generation" });
    expect(old.status).toBe(201);
    expect((await data(old)).status).toBe("draft");
  });
  it("resolves an activated registration and persists a reviewed result before completion", async () => {
    const registration = await call("/registry/icvs", "POST", { name: "Research ICV", role: "research", domain: "max-sport" }, "synthetic-Architect");
    expect(registration.status).toBe(201);
    expect((await data(registration)).status).toBe("inactive");
    expect(await data(await call("/registry/icvs/research-icv", "GET", undefined, "synthetic-Researcher"))).toMatchObject({ id: "research-icv", capabilities: ["research"], status: "inactive" });
    const created = await call("/workflows", "POST", { name: "Research Sportsbook Regulations", type: "research", module: "max-sport", requestedBy: "executive" }, "synthetic-Executive");
    expect(created.status).toBe(201);
    const { workflowId, status } = await data(created);
    expect(status).toBe("queued");
    expect((await call(`/workflows/${workflowId}/resolve`, "POST")).status).toBe(409);
    expect((await call("/registry/icvs/research-icv/activate", "POST", {}, "synthetic-Architect")).status).toBe(200);
    expect(await data(await call(`/workflows/${workflowId}/resolve`, "POST"))).toMatchObject({ selectedIcv: "research-icv", resolvedCapability: "research" });
    const assignmentResponse = await call("/assignments", "POST", { workflowId, icvId: "research-icv" });
    expect(assignmentResponse.status).toBe(201);
    const { assignmentId } = await data(assignmentResponse);
    expect((await call("/assignments", "POST", { workflowId, icvId: "research-icv" })).status).toBe(409);
    expect((await call(`/workflows/${workflowId}/complete`, "POST")).status).toBe(409);
    const send = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ model, choices: [{ message: { content: "Synthetic summary" } }], usage: { prompt_tokens: 20, completion_tokens: 5 } }));
    const execution = await call(`/assignments/${assignmentId}/execute`, "POST", { sourceText: "Synthetic source material" });
    expect(execution.status).toBe(200);
    expect(await data(execution)).toMatchObject({ assignmentId, status: "running" });
    expect(send).toHaveBeenCalledOnce();
    expect((await call(`/assignments/${assignmentId}/execute`, "POST", { sourceText: "Again" })).status).toBe(409);
    const observed = await data(await call(`/assignments/${assignmentId}`));
    expect(observed).toMatchObject({ status: "running", sourceText: "Synthetic source material", generatedText: "Synthetic summary" });
    expect((await call(`/workflows/${workflowId}/complete`, "POST")).status).toBe(409);
    expect(await data(await call(`/assignments/${assignmentId}/result`, "POST", { summary: "Reviewed summary", artifacts: [], metadata: {} }))).toMatchObject({ status: "accepted" });
    expect(await data(await call(`/workflows/${workflowId}/complete`, "POST"))).toMatchObject({ status: "completed" });
    const history = await data(await call(`/workflows/history/${workflowId}`));
    expect(history.transitions.map((e: { newStatus: string }) => e.newStatus)).toEqual(["draft", "queued", "running", "review", "completed"]);
    expect(await data(await call(`/assignments?workflowId=${workflowId}`))).toMatchObject({ items: [{ assignmentId, status: "completed", summary: "Reviewed summary" }] });
    const limited = await data(await call(`/assignments/${assignmentId}`, "GET", undefined, "synthetic-Researcher"));
    expect(limited).toMatchObject({ assignmentId, status: "completed", sourceText: null, generatedText: null, summary: null });
  });
  it("records a failed inference, preserves the failure on requeue and can retry once", async () => {
    const created = await data(await call("/workflows", "POST", { name: "Retry research", type: "research", module: "max-sport" }));
    const workflowId = created.workflowId;
    expect((await call(`/workflows/${workflowId}/resolve`, "POST")).status).toBe(200);
    const { assignmentId } = await data(await call("/assignments", "POST", { workflowId, icvId: "research-icv" }));
    const send = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ error: "synthetic upstream error" }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ model, choices: [{ message: { content: "Retry summary" } }], usage: { prompt_tokens: 20, completion_tokens: 5 } }));
    expect((await call(`/assignments/${assignmentId}/execute`, "POST", { sourceText: "Synthetic research" })).status).toBe(503);
    expect(await data(await call(`/workflows/${workflowId}`))).toMatchObject({ status: "failed" });
    expect((await call(`/workflows/requeue/${workflowId}`, "POST", { reason: "provider recovered" })).status).toBe(200);
    expect(await data(await call(`/assignments/${assignmentId}`))).toMatchObject({ status: "assigned" });
    expect((await call(`/assignments/${assignmentId}/execute`, "POST", { sourceText: "Synthetic research" })).status).toBe(200);
    expect(send).toHaveBeenCalledTimes(2);
    const detail = await data(await call(`/workflows/history/${workflowId}`));
    expect(detail.workflow.failedAttempts).toHaveLength(1);
    expect(detail.transitions.map((e: { newStatus: string }) => e.newStatus)).toEqual(["draft", "queued", "running", "failed", "queued", "running"]);
  });
  it("rejects replayed execution and scopes assignment cursors", async () => {
    const first = await data(await call("/assignments?limit=1"));
    expect(first.hasMore).toBe(true);
    expect(first.nextCursor).toBeTruthy();
    expect((await call(`/workflows?cursor=${encodeURIComponent(first.nextCursor)}`)).status).toBe(400);
    expect((await call(`/assignments?workflowId=some-other-workflow&cursor=${encodeURIComponent(first.nextCursor)}`)).status).toBe(400);
    expect((await call(`/assignments/${first.items[0].assignmentId}/execute`, "POST", { sourceText: "replay" })).status).toBe(409);
  });
  it("does not run a concurrent duplicate or save a result after cancellation", async () => {
    const { workflowId } = await data(await call("/workflows", "POST", { name: "Cancel research", type: "research", module: "max-sport" }));
    expect((await call(`/workflows/${workflowId}/resolve`, "POST")).status).toBe(200);
    const { assignmentId } = await data(await call("/assignments", "POST", { workflowId, icvId: "research-icv" }));
    let started!: () => void;
    let finish!: (response: Response) => void;
    const entered = new Promise<void>((resolve) => { started = resolve; });
    const upstream = new Promise<Response>((resolve) => { finish = resolve; });
    const send = vi.spyOn(globalThis, "fetch").mockImplementation(() => { started(); return upstream; });
    const ongoing = call(`/assignments/${assignmentId}/execute`, "POST", { sourceText: "Synthetic source" });
    await entered;
    expect((await call(`/assignments/${assignmentId}/execute`, "POST", { sourceText: "Duplicate" })).status).toBe(409);
    expect((await call(`/workflows/cancel/${workflowId}`, "POST")).status).toBe(200);
    finish(Response.json({ model, choices: [{ message: { content: "Too late" } }], usage: { prompt_tokens: 20, completion_tokens: 5 } }));
    expect((await ongoing).status).toBe(409);
    expect(send).toHaveBeenCalledOnce();
    expect(await data(await call(`/workflows/${workflowId}`))).toMatchObject({ status: "cancelled" });
    expect(await data(await call(`/assignments/${assignmentId}`))).toMatchObject({ status: "failed", resultId: null });
  });
  it("preserves the existing history route for IDs named resolve or complete", async () => {
    const engine = new WorkflowEngine(new D1WorkflowStore(bindings.DB, "governor"));
    for (const id of ["resolve", "complete"]) {
      await engine.register({ workflowId: id, name: id, module: "max-sport", status: "draft", progress: 0, assignedIcvs: [], steps: [], createdAt: new Date().toISOString(), createdBy: "governor", correlationId: id });
      expect(await data(await call(`/workflows/history/${id}`))).toMatchObject({ workflow: { workflowId: id } });
    }
  });
});
