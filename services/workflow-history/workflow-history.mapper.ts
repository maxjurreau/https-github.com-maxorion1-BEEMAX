import type { StoredWorkflow, Workflow } from "../../runtime/workflow-engine/types.js";
import type { WorkflowHistoryRecord } from "./workflow-history.types.js";

export interface StateRow { workflow_id: string; status: string; revision: number; payload: string }
export interface EventRow { id: string; workflow_id: string; correlation_id: string; workflow_name: string; module_name: string; previous_status: WorkflowHistoryRecord["previousStatus"]; new_status: WorkflowHistoryRecord["newStatus"]; actor: string; metadata: string; created_at: string }
export function mapState(row: StateRow): StoredWorkflow {
  const workflow = JSON.parse(row.payload) as Workflow;
  if (!workflow || workflow.workflowId !== row.workflow_id || workflow.status !== row.status || !Number.isSafeInteger(row.revision) || row.revision < 1)
    throw new Error("Invalid stored workflow");
  return { workflow, revision: row.revision };
}
export function mapEvent(row: EventRow): WorkflowHistoryRecord {
  return { id: row.id, workflowId: row.workflow_id, correlationId: row.correlation_id, name: row.workflow_name,
    module: row.module_name, previousStatus: row.previous_status, newStatus: row.new_status, timestamp: row.created_at,
    actor: row.actor, metadata: JSON.parse(row.metadata) as { progress: number } };
}
