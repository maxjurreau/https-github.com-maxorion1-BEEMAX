import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";
const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
async function get(path: string, token = "synthetic-test-token") {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }), bindings, ctx);
  await waitOnExecutionContext(ctx); return response;
}
describe("BEEMAX read-only compatibility", () => {
  it("preserves staff access and the documented summary shape without inventing simulation activity", async () => {
    expect((await get("/api/bemax/summary", "")).status).toBe(401);
    const response = await get("/api/bemax/summary");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "available", risks: [], opportunities: [], approvals: [], providerHealth: expect.any(Array), simulationActivity: null, recommendedActions: expect.any(Array) });
  });
  it("serves the legacy risks alias from real risk data", async () => {
    const response = await get("/api/bemax/risks");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ risks: [], count: 0 });
  });
});
