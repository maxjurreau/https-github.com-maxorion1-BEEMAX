import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../../apps/worker/src/index";
import type { Env } from "../../apps/worker/src/types";
import { D1CapabilityRegistry, resolveCapability } from "../../apps/worker/src/icvs/capability-resolver";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
async function call(path: string, method = "GET", body?: unknown, token = "synthetic-test-token") {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }), bindings, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
const base = "/api/registry/icvs";

describe("ICV administrative registry", () => {
  it("requires Governor access and audits denied requests", async () => {
    expect((await call(base, "GET", undefined, "")).status).toBe(401);
    expect((await call(base, "GET", undefined, "synthetic-operator-token")).status).toBe(403);
    const audit = await bindings.DB.prepare("SELECT event_type,actor FROM security_audit WHERE event_type IN ('auth_failure','permission_denied')").all();
    expect(audit.results).toEqual(expect.arrayContaining([
      expect.objectContaining({ event_type: "auth_failure" }),
      expect.objectContaining({ event_type: "permission_denied", actor: "operator" }),
    ]));
  });
  it("persists bounded registrations and enforces lifecycle and archived immutability", async () => {
    const body = { id: "research-icv", name: "Research ICV", role: "research", domain: "global", supervisor: "bemax", permissions: ["read"] };
    const created = await call(base, "POST", body);
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ id: body.id, status: "inactive", supervisor: "bemax", permissions: ["read"] });
    expect((await call(base, "POST", body)).status).toBe(409);
    expect((await call(`${base}/research-icv`, "PATCH", { status: "active" })).status).toBe(400);
    expect((await call(`${base}/research-icv/activate`, "POST")).status).toBe(200);
    expect(await resolveCapability(new D1CapabilityRegistry(bindings.DB), "research")).toEqual({ capability: "research", icvId: "research-icv" });
    expect((await call(`${base}/research-icv`, "PATCH", { supervisor: null })).status).toBe(409);
    expect((await call(`${base}/research-icv`, "PATCH", { description: "Updated" })).status).toBe(200);
    const metadataAudit = await bindings.DB.prepare("SELECT actor,resource,details FROM security_audit WHERE event_type='icv_registry_update' AND resource=?").bind(body.id).first<{ actor: string; resource: string; details: string }>();
    expect(metadataAudit).toMatchObject({ actor: "governor", resource: body.id });
    expect(JSON.parse(metadataAudit!.details)).toMatchObject({ descriptionChanged: 1 });
    expect((await call(`${base}/research-icv/suspend`, "POST")).status).toBe(200);
    await expect(resolveCapability(new D1CapabilityRegistry(bindings.DB), "research")).rejects.toMatchObject({ code: "ICV_001" });
    expect((await call(`${base}/research-icv/archive`, "POST")).status).toBe(200);
    expect((await call(`${base}/research-icv/activate`, "POST")).status).toBe(409);
    expect((await call(`${base}/research-icv`, "PATCH", { name: "Changed" })).status).toBe(409);
    const events = await bindings.DB.prepare("SELECT previous_status,new_status,actor FROM icv_lifecycle_events WHERE icv_id=? ORDER BY rowid").bind(body.id).all();
    expect(events.results).toEqual([
      { previous_status: null, new_status: "inactive", actor: "governor" },
      { previous_status: "inactive", new_status: "active", actor: "governor" },
      { previous_status: "active", new_status: "suspended", actor: "governor" },
      { previous_status: "suspended", new_status: "archived", actor: "governor" },
    ]);
  });
  it("requires a supervisor for activation and bounds list pages", async () => {
    expect((await call(base, "POST", { id: "alpha", name: "Alpha", role: "research", domain: "global" })).status).toBe(201);
    const denied = await call(`${base}/alpha/activate`, "POST");
    expect(denied.status).toBe(409);
    expect(await denied.json()).toMatchObject({ code: "ICV_005" });
    expect((await call(`${base}/alpha`, "PATCH", { supervisor: "bemax" })).status).toBe(200);
    const concurrent = await Promise.all([call(`${base}/alpha/activate`, "POST"), call(`${base}/alpha/activate`, "POST")]);
    expect(concurrent.map((response) => response.status).sort()).toEqual([200, 409]);
    const page = await (await call(`${base}?limit=1`)).json() as { items: { id: string }[]; nextCursor: string; hasMore: boolean };
    expect(page).toMatchObject({ items: [{ id: "alpha" }], nextCursor: "alpha", hasMore: true });
    const next = await (await call(`${base}?limit=1&cursor=${page.nextCursor}`)).json() as { items: { id: string }[] };
    expect(next.items[0]?.id).toBe("research-icv");
    expect((await call(`${base}?limit=101`)).status).toBe(400);
  });
});
