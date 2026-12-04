import type { StaffIdentity } from "../../apps/worker/src/access.js";

export type WorkflowPermission = "workflow.read" | "workflow.create" | "workflow.history.read" | "workflow.history.detail" | "workflow.requeue" | "workflow.manage";
export function hasWorkflowPermission(identity: StaffIdentity, permission: WorkflowPermission): boolean {
  if (identity.role === "Governor") return true;
  if (permission === "workflow.read") return true;
  return identity.role === "Executive" && ["workflow.create", "workflow.history.read", "workflow.history.detail"].includes(permission);
}
