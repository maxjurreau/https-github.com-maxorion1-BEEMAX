import type { WorkflowStatus } from "./types.js";

export const workflowTransitions: Readonly<Record<WorkflowStatus, readonly WorkflowStatus[]>> = {
  draft: ["queued"],
  queued: ["running", "cancelled"],
  running: ["review", "failed", "cancelled"],
  review: ["completed", "failed"],
  failed: ["queued"],
  completed: ["archived"],
  cancelled: ["archived"],
  archived: [],
};

export function canTransition(from: WorkflowStatus, to: WorkflowStatus): boolean {
  return from === to || workflowTransitions[from].includes(to);
}
