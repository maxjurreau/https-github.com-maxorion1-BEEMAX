import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../../apps/worker/src/index";
import { sha256 } from "../../apps/worker/src/access";
import type { Env } from "../../apps/worker/src/types";
import { createTestJwt } from "../fixtures/auth/jwt";
import { governorToken } from "../fixtures/auth/governor.fixture";
import { architectToken } from "../fixtures/auth/architect.fixture";
import { executiveToken } from "../fixtures/auth/executive.fixture";
import { researcherToken } from "../fixtures/auth/researcher.fixture";
const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
let staffCredentials: string;
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  staffCredentials = JSON.stringify(await Promise.all(["Admin", "Operator", "Read Only"].map(async (role, i) => ({ id: `staff-${i}`, role, tokenSha256: await sha256(`staff-token-${i}`) }))));
});
async function call(path: string, token: string, method = "GET", body?: unknown) {
  const ctx = createExecutionContext();
  const result = await worker.fetch(new Request(`https://portal.test${path}`, { method, headers: { ...(token && { Authorization: `Bearer ${token}` }), "Content-Type": "application/json" }, ...(body !== undefined && { body: JSON.stringify(body) }) }), { ...bindings, STAFF_CREDENTIALS: staffCredentials }, ctx);
  await waitOnExecutionContext(ctx); return result;
}
describe("private API authorization", () => {
  it("allows Governor and rejects missing credentials", async () => {
    expect((await call("/api/security/metrics", "synthetic-test-token")).status).toBe(200);
    expect((await call("/api/security/metrics", "")).status).toBe(401);
  });
  for (const [index, role] of ["Admin", "Operator", "Read Only"].entries()) {
    it(`denies ${role} security access and workflow requeue, and audits the verified role`, async () => {
      const token = `staff-token-${index}`;
      expect((await call("/api/security/metrics", token)).status).toBe(403);
      const denial = await call("/api/workflows/requeue/wf-1", token, "POST", { reason: "recovery" });
      expect(denial.status).toBe(403);
      expect(await denial.json()).toMatchObject({ code: "AUTHZ_003" });
      const event = await bindings.DB.prepare("SELECT user_id,role,resource,reason FROM authorization_audit WHERE user_id=? AND resource=? ORDER BY rowid DESC LIMIT 1")
        .bind(`staff-${index}`, "workflow.requeue").first();
      expect(event).toMatchObject({ user_id: `staff-${index}`, role, resource: "workflow.requeue", reason: "insufficient_permissions" });
    });
  }
  it("does not trust signed JWT claims as existing staff credentials", async () => {
    for (const claims of [governorToken, architectToken, executiveToken, researcherToken]) {
      expect((await call("/api/security/metrics", await createTestJwt(claims))).status).toBe(401);
    }
  });
  it("records authorization failures on existing gateway APIs too", async () => {
    expect((await call("/api/modules", "staff-token-1", "POST", {})).status).toBe(403);
    const event = await bindings.DB.prepare("SELECT user_id,role,resource FROM authorization_audit WHERE user_id=? AND resource=? ORDER BY rowid DESC LIMIT 1").bind("staff-1", "api.other").first();
    expect(event).toMatchObject({ user_id: "staff-1", role: "Operator", resource: "api.other" });
  });
});
