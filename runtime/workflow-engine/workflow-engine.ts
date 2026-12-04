import { workflowTransitions } from "./state-machine.js";
import { assertTransition } from "./transition-validator.js";
import type { StoredWorkflow, Workflow, WorkflowStore } from "./types.js";

const copy = (workflow: Workflow): Workflow => structuredClone(workflow);

/** Local-only example store: data is lost when this instance is discarded. */
export class InMemoryWorkflowStore implements WorkflowStore {
  private readonly workflows = new Map<string, StoredWorkflow>();
  async get(id: string): Promise<StoredWorkflow | undefined> {
    const record = this.workflows.get(id);
    return record && { workflow: copy(record.workflow), revision: record.revision };
  }
  async create(workflow: Workflow): Promise<boolean> {
    if (this.workflows.has(workflow.workflowId)) return false;
    this.workflows.set(workflow.workflowId, { workflow: copy(workflow), revision: 1 });
    return true;
  }
  async replace(id: string, expectedRevision: number, workflow: Workflow): Promise<boolean> {
    const existing = this.workflows.get(id);
    if (!existing || existing.revision !== expectedRevision || workflow.workflowId !== id) return false;
    this.workflows.set(id, { workflow: copy(workflow), revision: existing.revision + 1 });
    return true;
  }
  async list(): Promise<StoredWorkflow[]> {
    return [...this.workflows.values()].map(({ workflow, revision }) => ({ workflow: copy(workflow), revision }));
  }
}

function validate(workflow: Workflow): void {
  if (!workflow || typeof workflow.workflowId !== "string" || !workflow.workflowId.trim() ||
      typeof workflow.name !== "string" || !workflow.name.trim() || typeof workflow.module !== "string" || !workflow.module.trim() ||
      (workflow.type !== undefined && workflow.type !== "research") ||
      !Object.hasOwn(workflowTransitions, workflow.status) || !Number.isFinite(workflow.progress) ||
      workflow.progress < 0 || workflow.progress > 100 || !Array.isArray(workflow.assignedIcvs) ||
      !workflow.assignedIcvs.every((id) => typeof id === "string" && !!id.trim()) || !Array.isArray(workflow.steps) ||
      !workflow.steps.every((step) => step && typeof step.id === "string" && !!step.id.trim() &&
        typeof step.name === "string" && !!step.name.trim() && typeof step.assignedIcv === "string" && !!step.assignedIcv.trim() &&
        ["pending", "running", "complete", "failed"].includes(step.status)) ||
      typeof workflow.createdAt !== "string" || typeof workflow.correlationId !== "string" ||
      (workflow.createdBy !== undefined && typeof workflow.createdBy !== "string") ||
      (workflow.completedAt !== undefined && typeof workflow.completedAt !== "string"))
    throw new TypeError("Invalid workflow");
}

/** A contract prototype, not a scheduler or an execution service. */
export class WorkflowEngine {
  constructor(private readonly store: WorkflowStore = new InMemoryWorkflowStore()) {}
  async register(workflow: Workflow): Promise<void> {
    validate(workflow);
    if (workflow.status !== "draft") throw new Error("New workflows must be draft");
    if (workflow.failedAttempts?.length) throw new Error("New workflows cannot contain failed attempts");
    if (workflow.archivedFrom !== undefined) throw new Error("New workflows cannot contain archive history");
    if (!(await this.store.create(copy(workflow)))) throw new Error("Workflow already registered");
  }
  async get(id: string): Promise<Workflow | undefined> {
    const record = await this.store.get(id);
    return record && copy(record.workflow);
  }
  async update(id: string, partial: Partial<Workflow>): Promise<void> {
    const record = await this.store.get(id);
    if (!record) throw new Error("Workflow not found");
    const existing = copy(record.workflow);
    if (existing.status === "archived" ||
        ((existing.status === "completed" || existing.status === "cancelled") && (partial.status !== "archived" || Object.keys(partial).some((key) => key !== "status"))))
      throw new Error("Terminal workflow cannot be modified");
    if (partial.workflowId !== undefined && partial.workflowId !== id) throw new Error("Workflow ID cannot change");
    if ((partial.createdAt !== undefined && partial.createdAt !== existing.createdAt) ||
        (partial.createdBy !== undefined && partial.createdBy !== existing.createdBy) ||
        (partial.correlationId !== undefined && partial.correlationId !== existing.correlationId) ||
        (Object.hasOwn(partial, "type") && partial.type !== existing.type))
      throw new Error("Workflow lineage cannot change");
    if (partial.failedAttempts !== undefined) throw new Error("Failed attempt history cannot be changed");
    if (partial.archivedFrom !== undefined) throw new Error("Archive history cannot be changed");
    const requeue = existing.status === "failed" && partial.status === "queued";
    if (requeue && Object.keys(partial).some((key) => key !== "status")) throw new Error("Requeue cannot change workflow fields");
    const next = requeue ? { ...existing, status: "queued" as const, progress: 0,
      failedAttempts: [...(existing.failedAttempts ?? []), { status: "failed" as const, progress: existing.progress, steps: copy(existing).steps }] }
      : { ...existing, ...partial, workflowId: id,
          ...(partial.status === "archived" && (existing.status === "completed" || existing.status === "cancelled") ? { archivedFrom: existing.status } : {}) };
    validate(next);
    if (existing.status !== next.status) assertTransition(existing.status, next.status);
    if (!(await this.store.replace(id, record.revision, copy(next)))) throw new Error("Workflow changed concurrently");
  }
  async list(): Promise<Workflow[]> { return (await this.store.list()).map(({ workflow }) => copy(workflow)); }
  async requeue(id: string): Promise<void> {
    const record = await this.get(id);
    if (!record) throw new Error("Workflow not found");
    if (record.status !== "failed") throw new Error("Only failed workflows can be requeued");
    await this.update(id, { status: "queued" });
  }
}
