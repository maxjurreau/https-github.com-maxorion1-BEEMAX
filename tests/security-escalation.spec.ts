import { describe, expect, it } from "vitest";
import { escalationFor } from "../services/security/escalation-service";
import { runEscalationWorker } from "../services/security/escalation-worker";

const now = new Date("2026-12-03T12:00:00.000Z");
const alert = { id: "alert-1", category: "permission_denied", severity: "critical", status: "open", createdAt: "2026-12-03T11:00:00.000Z" };
const policies = { permission_denied: { escalateAfterMinutes: 30 } };
describe("escalation contract", () => {
  it("skips invalid, resolved, early and unconfigured alerts", () => {
    expect(escalationFor({ ...alert, createdAt: "invalid" }, policies, now)).toBeUndefined();
    expect(escalationFor({ ...alert, status: "resolved" }, policies, now)).toBeUndefined();
    expect(escalationFor({ ...alert, status: "archived" }, policies, now)).toBeUndefined();
    expect(escalationFor({ ...alert, category: "unknown" }, policies, now)).toBeUndefined();
    expect(escalationFor({ ...alert, createdAt: "2026-12-03T11:59:00.000Z" }, policies, now)).toBeUndefined();
  });
  it("uses atomic create-once keys so repeated runs do not duplicate an escalation", async () => {
    const keys = new Set<string>();
    const repository = { listOpen: async () => [alert], createOnce: async (value: { key: string }) => {
      if (keys.has(value.key)) return false; keys.add(value.key); return true;
    } };
    expect(await runEscalationWorker(repository, policies, now)).toEqual({ created: 1, errors: 0 });
    expect(await runEscalationWorker(repository, policies, now)).toEqual({ created: 0, errors: 0 });
    expect(keys.size).toBe(1);
  });
});
