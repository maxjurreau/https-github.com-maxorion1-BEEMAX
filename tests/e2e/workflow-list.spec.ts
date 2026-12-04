import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../../apps/worker/src/index";
import type { Env } from "../../apps/worker/src/types";
import { WorkflowEngine } from "../../runtime/workflow-engine/workflow-engine";
import { D1WorkflowStore } from "../../services/workflow-history/repository";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const engine = new WorkflowEngine(new D1WorkflowStore(bindings.DB, "governor"));
interface Page { items: { workflowId: string }[]; nextCursor: string | null; hasMore: boolean }
async function request(path: string, token = "synthetic-test-token", config: Env = bindings) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test/api/workflows${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }), config, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
async function make(id: string, createdAt: string, historical = false) {
  await engine.register({ workflowId: id, name: id, module: "max-sport", status: "draft", progress: 0, assignedIcvs: [], steps: [], createdAt, createdBy: "governor", correlationId: id });
  if (historical) { await engine.update(id, { status: "queued" }); await engine.update(id, { status: "cancelled" }); }
}
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
describe("workflow list and detail", () => {
  it("returns an empty page and enforces Governor access", async () => {
    expect(await (await request("")).json()).toEqual({ items: [], hasMore: false, nextCursor: null });
    expect((await request("", "")).status).toBe(401);
    expect((await request("", "synthetic-operator-token")).status).toBe(200);
  });
  it("continues deterministically across timestamp ties and concurrent inserts", async () => {
    const now = Date.now();
    const timestamp = new Date(now - 10000).toISOString();
    for (let i = 0; i < 60; i++) await make(`list-${String(i).padStart(3, "0")}`, timestamp, i < 3);
    const first = await (await request("")).json() as Page;
    expect(first.items).toHaveLength(25);
    expect(first.hasMore).toBe(true);
    expect(first.nextCursor).toBeTruthy();
    await make("list-new", new Date(now - 1000).toISOString());
    const all = [...first.items];
    let page = first;
    while (page.hasMore) {
      page = await (await request(`?cursor=${encodeURIComponent(page.nextCursor!)}`)).json() as Page;
      all.push(...page.items);
      expect(all.length).toBeLessThanOrEqual(60);
    }
    expect(page.nextCursor).toBeNull();
    expect(all.map((item) => item.workflowId)).toEqual(Array.from({ length: 60 }, (_, i) => `list-${String(59 - i).padStart(3, "0")}`));
    const capped = await (await request("?limit=9999")).json() as Page;
    expect(capped.items).toHaveLength(61);
    expect(capped.items[0]?.workflowId).toBe("list-new");
    const history = await (await request("/history?limit=1")).json() as Page;
    expect(history.nextCursor).toBeTruthy();
    expect((await request(`?cursor=${encodeURIComponent(history.nextCursor!)}`)).status).toBe(400);
    expect((await request(`/history?cursor=${encodeURIComponent(first.nextCursor!)}`)).status).toBe(400);
    expect((await request("?cursor=bad-cursor")).status).toBe(400);
    expect((await request(`?cursor=${encodeURIComponent(first.nextCursor!.slice(0, -1) + "!")}`)).status).toBe(400);
    expect((await request("?limit=0")).status).toBe(400);
    expect((await request("?limit=1&limit=2")).status).toBe(400);
    const noSecret = { ...bindings, WORKFLOW_CURSOR_SIGNING_KEY: undefined };
    expect((await request("?limit=1", "synthetic-test-token", noSecret)).status).toBe(503);
    expect((await request("?limit=100", "synthetic-test-token", noSecret)).status).toBe(200);
  });
  it("reads a workflow and handles missing or invalid IDs", async () => {
    expect(await (await request("/list-001")).json()).toMatchObject({ workflowId: "list-001", name: "list-001", status: "cancelled" });
    expect((await request("/missing")).status).toBe(404);
    expect((await request("/bad%20id")).status).toBe(400);
    expect((await request("/create")).status).toBe(405);
  });
});
