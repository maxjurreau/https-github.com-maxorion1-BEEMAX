import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, describe, expect, it } from "vitest";
const bindings = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[]; TEST_ROLLBACKS: Record<string, string> };
beforeEach(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
const exists = async (name: string) => !!await bindings.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(name).first();
describe("guarded D1 rollbacks", () => {
  it("refuses to discard ICV registrations or audit history", async () => {
    const now = new Date().toISOString();
    await bindings.DB.prepare("INSERT INTO icv_registry(id,name,role,domain,status,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)")
      .bind("icv-rollback", "Test", "research", "global", "inactive", "governor", now, now).run();
    await bindings.DB.prepare("INSERT INTO icv_capabilities(icv_id,capability) VALUES(?,?)").bind("icv-rollback", "research").run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0025_supervised_research"]!)).rejects.toThrow(/CHECK/);
    expect(await exists("icv_capabilities")).toBe(true);
    await bindings.DB.prepare("DELETE FROM icv_capabilities WHERE icv_id=?").bind("icv-rollback").run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0024_icv_registry_foundation"]!)).rejects.toThrow(/CHECK/);
    expect(await exists("icv_registry")).toBe(true);
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS count FROM icv_lifecycle_events").first<{ count: number }>())?.count).toBe(1);
    await bindings.DB.prepare("DELETE FROM icv_lifecycle_events WHERE icv_id=?").bind("icv-rollback").run();
    await bindings.DB.prepare("DELETE FROM icv_registry WHERE id=?").bind("icv-rollback").run();
    await bindings.DB.prepare("INSERT INTO security_audit(id,event_type,created_at) VALUES(?,?,?)").bind("audit-test", "auth_failure", now).run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0022_security_audit"]!)).rejects.toThrow(/CHECK/);
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS count FROM security_audit").first<{ count: number }>())?.count).toBe(1);
    await bindings.DB.prepare("DELETE FROM security_audit WHERE id=?").bind("audit-test").run();
    await bindings.DB.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).bind("wf-rollback", "Test", "test", "draft", 0, "corr", "governor", now, now, "governor", 1, "{}").run();
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0021_workflow_history"]!)).rejects.toThrow(/CHECK/);
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS count FROM workflow_history").first<{ count: number }>())?.count).toBe(1);
    await bindings.DB.prepare("DELETE FROM workflow_history WHERE workflow_id=?").bind("wf-rollback").run();
    await bindings.DB.prepare("DELETE FROM workflows WHERE workflow_id=?").bind("wf-rollback").run();
  });
  it("removes empty new tables in reverse migration order", async () => {
    for (const [migration, tables] of [
      ["0025_supervised_research", ["workflow_results", "supervised_research", "icv_capabilities", "supervised_transition_guard"]],
      ["0024_icv_registry_foundation", ["icv_registry", "icv_lifecycle_events", "icv_assignments"]],
      ["0023_security_escalation_archive", ["security_escalations", "workflow_history_archive"]],
      ["0022_security_audit", ["security_alerts", "security_audit", "authorization_audit"]],
      ["0021_workflow_history", ["workflow_history", "workflows"]],
    ] as const) {
      for (const table of tables) expect(await exists(table)).toBe(true);
      await bindings.DB.exec(bindings.TEST_ROLLBACKS[migration]!);
      for (const table of tables) expect(await exists(table)).toBe(false);
    }
    await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
    for (const table of ["workflow_results", "supervised_research", "icv_capabilities", "icv_registry", "icv_lifecycle_events", "icv_assignments", "security_escalations", "workflow_history_archive", "security_audit", "workflow_history"]) expect(await exists(table)).toBe(true);
  });

});
