import { describe, expect, it } from "vitest";
import { WorkflowEngine, InMemoryWorkflowStore } from "../runtime/workflow-engine/workflow-engine";
import type { Workflow } from "../runtime/workflow-engine/types";

const draft = (): Workflow => ({ workflowId: "wf-1", name: "Test", module: "max-sport", status: "draft", progress: 0,
  assignedIcvs: [], steps: [], createdAt: "", correlationId: "" });

describe("workflow contract prototype", () => {
  it("registers a draft and follows the declared transitions", async () => {
    const engine = new WorkflowEngine();
    await engine.register(draft());
    expect(await engine.list()).toHaveLength(1);
    await expect(engine.update("wf-1", { status: "running" })).rejects.toThrow("Invalid workflow transition");
    await engine.update("wf-1", { status: "queued" });
    await engine.update("wf-1", { status: "running", progress: 25 });
    expect(await engine.get("wf-1")).toMatchObject({ status: "running", progress: 25 });
    await engine.update("wf-1", { status: "failed" });
    await engine.update("wf-1", { status: "queued" });
    await engine.update("wf-1", { status: "running" });
    await engine.update("wf-1", { status: "review" });
    await engine.update("wf-1", { status: "completed" });
    await expect(engine.update("wf-1", { name: "Changed" })).rejects.toThrow("Terminal workflow");
    await expect(engine.update("wf-1", { status: "archived", name: "Changed" })).rejects.toThrow("Terminal workflow");
    await engine.update("wf-1", { status: "archived" });
    expect(await engine.get("wf-1")).toMatchObject({ status: "archived", archivedFrom: "completed" });
    await expect(engine.update("wf-1", { name: "Changed" })).rejects.toThrow("Terminal workflow");
  });
  it("rejects missing, duplicate, invalid and identity-changing updates", async () => {
    const engine = new WorkflowEngine();
    await expect(engine.update("missing", { status: "running" })).rejects.toThrow("Workflow not found");
    await expect(engine.register({ ...draft(), status: "running" })).rejects.toThrow("draft");
    await engine.register(draft());
    await expect(engine.register(draft())).rejects.toThrow("already registered");
    await expect(engine.update("wf-1", { workflowId: "other" })).rejects.toThrow("ID cannot change");
    await expect(engine.update("wf-1", { progress: 101 })).rejects.toThrow("Invalid workflow");
    expect(await engine.get("wf-1")).toMatchObject({ status: "draft", progress: 0 });
  });
  it("isolates inputs, returned values and independent in-memory stores", async () => {
    const engine = new WorkflowEngine();
    const item = draft();
    item.assignedIcvs.push("research-icv");
    await engine.register(item);
    item.assignedIcvs.push("writer-icv");
    (await engine.get("wf-1"))!.assignedIcvs.push("review-icv");
    (await engine.list())[0]!.assignedIcvs.push("analysis-icv");
    expect((await engine.get("wf-1"))!.assignedIcvs).toEqual(["research-icv"]);
    expect(await new WorkflowEngine().list()).toEqual([]);
  });
  it("rejects concurrent updates from the same revision", async () => {
    const store = new InMemoryWorkflowStore();
    const engine = new WorkflowEngine(store);
    await engine.register(draft());
    const [a, b] = await Promise.allSettled([
      engine.update("wf-1", { status: "queued" }), engine.update("wf-1", { name: "Other name" }),
    ]);
    expect([a.status, b.status].sort()).toEqual(["fulfilled", "rejected"]);
    expect(await engine.get("wf-1")).toMatchObject({ workflowId: "wf-1" });
  });
  it("allows cancellation from queued or running and retains a terminal record", async () => {
    const engine = new WorkflowEngine();
    await engine.register(draft());
    await engine.update("wf-1", { status: "queued" });
    await engine.update("wf-1", { status: "running" });
    await engine.update("wf-1", { status: "cancelled" });
    await expect(engine.update("wf-1", { status: "running" })).rejects.toThrow("Terminal workflow");
    await engine.update("wf-1", { status: "archived" });
    expect(await engine.get("wf-1")).toMatchObject({ status: "archived", archivedFrom: "cancelled" });
  });
});
