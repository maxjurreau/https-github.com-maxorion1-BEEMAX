import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import type { Env } from "../src/types";
import { D1WorkflowStore } from "../../../services/workflow-history/repository";
import { WorkflowEngine } from "../../../runtime/workflow-engine/workflow-engine";
const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
describe("ICV administrative foundation", () => {
  it("enforces lifecycle transitions and records actor and time atomically", async () => {
    const now = new Date().toISOString();
    await bindings.DB.prepare(`INSERT INTO icv_registry(id,name,role,domain,status,updated_by,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?)`).bind("icv-test", "Test ICV", "analysis", "max-sport", "inactive", "governor", now, now).run();
    await expect(bindings.DB.prepare("UPDATE icv_registry SET status='archived' WHERE id=?").bind("icv-test").run()).rejects.toThrow();
    await expect(bindings.DB.prepare("UPDATE icv_registry SET status='suspended' WHERE id=?").bind("icv-test").run()).rejects.toThrow();
    await bindings.DB.prepare("UPDATE icv_registry SET status='active',updated_by=?,updated_at=? WHERE id=?").bind("governor", now, "icv-test").run();
    await bindings.DB.prepare("UPDATE icv_registry SET status='suspended',updated_at=? WHERE id=?").bind(now, "icv-test").run();
    await bindings.DB.prepare("UPDATE icv_registry SET status='active',updated_at=? WHERE id=?").bind(now, "icv-test").run();
    const events = await bindings.DB.prepare("SELECT previous_status,new_status,actor FROM icv_lifecycle_events WHERE icv_id=? ORDER BY rowid").bind("icv-test").all();
    expect(events.results).toEqual([
      { previous_status: null, new_status: "inactive", actor: "governor" },
      { previous_status: "inactive", new_status: "active", actor: "governor" },
      { previous_status: "active", new_status: "suspended", actor: "governor" },
      { previous_status: "suspended", new_status: "active", actor: "governor" },
    ]);
  });
  it("assigns only registered active ICVs to existing workflows", async () => {
    const now = new Date().toISOString();
    const engine = new WorkflowEngine(new D1WorkflowStore(bindings.DB, "governor"));
    await engine.register({ workflowId: "wf-icv-test", name: "Test", module: "max-sport", status: "draft", progress: 0, assignedIcvs: [], steps: [], createdAt: now, createdBy: "governor", correlationId: "corr-test" });
    await bindings.DB.prepare("INSERT INTO icv_assignments(id,workflow_id,icv_id,status,assigned_by,assigned_at) VALUES(?,?,?,?,?,?)")
      .bind("assignment-1", "wf-icv-test", "icv-test", "assigned", "governor", now).run();
    await expect(bindings.DB.prepare("UPDATE icv_assignments SET status='running' WHERE id=?").bind("assignment-1").run()).rejects.toThrow();
    await bindings.DB.prepare("UPDATE icv_assignments SET status='accepted' WHERE id=?").bind("assignment-1").run();
    await expect(bindings.DB.prepare("UPDATE icv_assignments SET status='running' WHERE id=?").bind("assignment-1").run()).rejects.toThrow();
    await engine.update("wf-icv-test", { status: "queued" });
    await engine.update("wf-icv-test", { status: "running" });
    await bindings.DB.prepare("UPDATE icv_assignments SET status='running' WHERE id=?").bind("assignment-1").run();
    await bindings.DB.prepare("UPDATE icv_assignments SET status='failed' WHERE id=?").bind("assignment-1").run();
    await bindings.DB.prepare("UPDATE icv_assignments SET status='assigned' WHERE id=?").bind("assignment-1").run();
    await bindings.DB.prepare("UPDATE icv_assignments SET status='accepted' WHERE id=?").bind("assignment-1").run();
    await bindings.DB.prepare("UPDATE icv_assignments SET status='running' WHERE id=?").bind("assignment-1").run();
    await bindings.DB.prepare("UPDATE icv_assignments SET status='completed' WHERE id=?").bind("assignment-1").run();
    await expect(bindings.DB.prepare("UPDATE icv_assignments SET status='assigned' WHERE id=?").bind("assignment-1").run()).rejects.toThrow();
    await bindings.DB.prepare("UPDATE icv_registry SET status='suspended',updated_at=? WHERE id=?").bind(now, "icv-test").run();
    await expect(bindings.DB.prepare("INSERT INTO icv_assignments(id,workflow_id,icv_id,status,assigned_by,assigned_at) VALUES(?,?,?,?,?,?)")
      .bind("assignment-suspended", "wf-icv-test", "icv-test", "assigned", "governor", now).run()).rejects.toThrow();
    await bindings.DB.prepare("UPDATE icv_registry SET status='archived',updated_at=? WHERE id=?").bind(now, "icv-test").run();
    await expect(bindings.DB.prepare("INSERT INTO icv_assignments(id,workflow_id,icv_id,status,assigned_by,assigned_at) VALUES(?,?,?,?,?,?)")
      .bind("assignment-2", "wf-icv-test", "icv-test", "assigned", "governor", now).run()).rejects.toThrow();
    await expect(bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id=?").bind("icv-test").run()).rejects.toThrow();
  });
});
