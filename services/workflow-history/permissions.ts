import type { StaffIdentity } from "../../apps/worker/src/access.js";

export type WorkflowPermission = "workflow.history.read" | "workflow.history.detail" | "workflow.requeue" | "workflow.manage";
const governorPermissions: readonly WorkflowPermission[] = ["workflow.history.read", "workflow.history.detail", "workflow.requeue", "workflow.manage"];
/** No other staff role has been granted these new permissions. */
export function hasWorkflowPermission(identity: StaffIdentity, permission: WorkflowPermission): boolean {
  return identity.role === "Governor" && governorPermissions.includes(permission);
}
