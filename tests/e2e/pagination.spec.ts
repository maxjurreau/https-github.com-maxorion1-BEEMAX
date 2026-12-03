import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../../apps/worker/src/index";
import type { Env } from "../../apps/worker/src/types";
import { WorkflowEngine } from "../../runtime/workflow-engine/workflow-engine";
import { D1WorkflowStore } from "../../services/workflow-history/repository";
const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
interface Item { workflowId: string; createdAt: string }
interface Page { items: Item[]; nextCursor: string | null; hasMore: boolean; pageSize: number }
const engine = new WorkflowEngine(new D1WorkflowStore(bindings.DB, "governor"));
async function make(id: string, timestamp: string) {
  await engine.register({ workflowId: id, name: id, module: "max-sport", status: "draft", progress: 0, assignedIcvs: [], steps: [], createdAt: timestamp, createdBy: "governor", correlationId: id });
  await engine.update(id, { status: "queued" });
  await engine.update(id, { status: "cancelled" });
}
async function get(query: string) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test/api/workflows/history?${query}`, { headers: { Authorization: "Bearer synthetic-test-token" } }), bindings, ctx);
  await waitOnExecutionContext(ctx); return response;
}
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
describe("workflow history cursor continuity", () => {
  it("orders timestamp ties deterministically and retains all original records after a newer insert", async () => {
    const now = Date.now(), same = new Date(now - 10000).toISOString();
    const originals: Item[] = [];
    for (let i = 0; i < 60; i++) {
      const workflowId = `page-${String(i).padStart(3, "0")}`;
      const createdAt = i < 3 ? new Date(now - 20000).toISOString() : same;
      originals.push({ workflowId, createdAt }); await make(workflowId, createdAt);
    }
    originals.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.workflowId.localeCompare(a.workflowId));
    const first = await (await get("limit=25")).json() as Page;
    expect(first.items).toHaveLength(25); expect(first.hasMore).toBe(true); expect(first.nextCursor).toBeTruthy();
    await make("page-new", new Date(now - 1000).toISOString());
    const cursor = encodeURIComponent(first.nextCursor!);
    const [second, repeated] = await Promise.all([get(`limit=25&cursor=${cursor}`), get(`limit=25&cursor=${cursor}`)]);
    const secondPage = await second.json() as Page;
    expect(await repeated.json()).toEqual(secondPage);
    const traversed = [...first.items, ...secondPage.items];
    let page = secondPage;
    while (page.hasMore) {
      expect(page.nextCursor).toBeTruthy();
      page = await (await get(`limit=25&cursor=${encodeURIComponent(page.nextCursor!)}`)).json() as Page;
      traversed.push(...page.items);
      expect(traversed.length).toBeLessThanOrEqual(60);
    }
    expect(page.nextCursor).toBeNull();
    expect(new Set(traversed.map((item) => item.workflowId)).size).toBe(60);
    expect(traversed.map((item) => item.workflowId)).toEqual(originals.map((item) => item.workflowId));
    expect(traversed.some((item) => item.workflowId === "page-new")).toBe(false);
    const fresh = await (await get("limit=9999")).json() as Page;
    expect(fresh.pageSize).toBe(100); expect(fresh.items).toHaveLength(61); expect(fresh.items[0]?.workflowId).toBe("page-new");
    expect((await get("cursor=bad-cursor")).status).toBe(400);
    expect((await get("limit=0")).status).toBe(400);
  });
});
