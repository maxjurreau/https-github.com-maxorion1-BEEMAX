import { describe, expect, it } from "vitest";
import { WorkflowEngine } from "../runtime/workflow-engine/workflow-engine";
import { filterWorkflowHistory, activeWorkflowStatuses, historicalWorkflowStatuses } from "../runtime/workflow-engine/history-filter";
import { validateTransition, assertTransition } from "../runtime/workflow-engine/transition-validator";
import type { Workflow } from "../runtime/workflow-engine/types";

const draft = (): Workflow => ({ workflowId: "wf1", name: "test", module: "max-sport", status: "draft", progress: 0,
  assignedIcvs: ["research-icv"], steps: [], createdAt: "2026-12-03T14:00:00.000Z", createdBy: "governor", correlationId: "" });

async function failed(): Promise<WorkflowEngine> {
  const engine = new WorkflowEngine();
  await engine.register(draft());
  await engine.update("wf1", { status: "queued" });
  await engine.update("wf1", { status: "running", progress: 50, steps: [{ id: "research", name: "Research", assignedIcv: "research-icv", status: "complete" }] });
  await engine.update("wf1", { status: "failed" });
  return engine;
}

describe("workflow transitions and history", () => {
  it("validates transitions while allowing edits that do not change draft state", async () => {
    expect(validateTransition("draft", "queued")).toBe(true);
    expect(validateTransition("draft", "running")).toBe(false);
    expect(validateTransition("cancelled", "running")).toBe(false);
    expect(() => assertTransition("draft", "completed")).toThrow("Invalid workflow transition");
    const engine = new WorkflowEngine();
    await engine.register(draft());
    await engine.update("wf1", { name: "Edited draft" });
    expect((await engine.get("wf1"))?.name).toBe("Edited draft");
  });
  it("requeues failed work and preserves its prior progress and steps", async () => {
    const engine = await failed();
    await engine.requeue("wf1");
    const workflow = (await engine.get("wf1"))!;
    expect(workflow).toMatchObject({ status: "queued", progress: 0, failedAttempts: [{ status: "failed", progress: 50, steps: [{ id: "research", status: "complete" }] }] });
    await expect(engine.update("wf1", { failedAttempts: [] })).rejects.toThrow("history cannot be changed");
    await expect(engine.requeue("wf1")).rejects.toThrow("Only failed");
    await expect(engine.requeue("missing")).rejects.toThrow("not found");
  });
  it("captures failure history even when using the existing update API", async () => {
    const engine = await failed();
    await engine.update("wf1", { status: "queued" });
    expect(await engine.get("wf1")).toMatchObject({ status: "queued", progress: 0, failedAttempts: [{ progress: 50 }] });
  });
  it("filters by every supplied field and applies inclusive UTC dates", () => {
    const a = { ...draft(), status: "completed" as const, workflowId: "a" };
    const b = { ...draft(), status: "running" as const, workflowId: "b", module: "max-media", createdBy: "other", createdAt: "2026-12-04T00:00:00.000Z", assignedIcvs: ["writer-icv"] };
    const rows = [a, b];
    expect(filterWorkflowHistory(rows, { status: ["completed"], module: ["max-sport"], assignedIcv: ["research-icv"], createdBy: ["governor"], startDate: "2026-12-03", endDate: "2026-12-03" })).toEqual([a]);
    expect(filterWorkflowHistory(rows, { status: [] })).toEqual([]);
    expect(filterWorkflowHistory(rows, { assignedIcv: ["writer-icv"] })).toEqual([b]);
    expect(() => filterWorkflowHistory(rows, { startDate: "bad" })).toThrow("Invalid history date");
    expect(() => filterWorkflowHistory(rows, { startDate: "2026-12-04", endDate: "2026-12-03" })).toThrow("Invalid history date range");
    expect(activeWorkflowStatuses).toContain("queued");
    expect(historicalWorkflowStatuses).toContain("failed");
  });
});
