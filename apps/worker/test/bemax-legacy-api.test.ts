import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
async function call(path: string, token = "synthetic-test-token", method = "GET") {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, {
    method, headers: token ? { Authorization: `Bearer ${token}` } : {},
  }), bindings, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

describe("BEEMAX dashboard compatibility", () => {
  it("returns the dashboard fields and a working risk alias for authenticated staff", async () => {
    const summary = await call("/api/bemax/summary");
    expect(summary.status).toBe(200);
    expect(await summary.json()).toMatchObject({
      actorId: "governor", portfolio: expect.objectContaining({ totalProducts: expect.any(Number) }),
      openRisks: expect.any(Array), openOpportunities: expect.any(Array), recommendedActions: expect.any(Array),
    });
    const risks = await call("/api/bemax/risks");
    expect(risks.status).toBe(200);
    expect(await risks.json()).toMatchObject({ risks: expect.any(Array), count: expect.any(Number) });
  });
  it("enforces authentication and rejects writes to the read routes", async () => {
    expect((await call("/api/bemax/summary", "")).status).toBe(401);
    expect((await call("/api/bemax/risks", "synthetic-test-token", "POST")).status).toBe(405);
  });
});
