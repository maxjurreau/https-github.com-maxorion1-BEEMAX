import { workflowTransitions } from "./state-machine.js";
import type { WorkflowStatus } from "./types.js";

/** True only for an explicit state change listed in the transition map. */
export function validateTransition(current: WorkflowStatus, next: WorkflowStatus): boolean {
  return workflowTransitions[current]?.includes(next) ?? false;
}

export function assertTransition(current: WorkflowStatus, next: WorkflowStatus): void {
  if (!validateTransition(current, next)) throw new Error(`Invalid workflow transition: ${current} -> ${next}`);
}
