import type { Workflow, WorkflowStatus } from "../../runtime/workflow-engine/types.js";

export interface WorkflowHistoryRecord {
  id: string;
  workflowId: string;
  correlationId: string;
  name: string;
  module: string;
  previousStatus: WorkflowStatus | null;
  newStatus: WorkflowStatus;
  timestamp: string;
  actor: string;
  metadata: { progress: number; reason?: string | null };
}
export interface WorkflowHistoryQuery { page?: number; pageSize?: number; cursor?: string; status?: WorkflowStatus; module?: string }
export interface PagedWorkflowHistory { items: Workflow[]; page: number | null; pageSize: number; total: number; totalPages: number; nextCursor: string | null; hasMore: boolean }
