import type { Workflow, WorkflowStatus } from "./types.js";

export interface WorkflowHistoryFilter {
  status?: string[];
  module?: string[];
  assignedIcv?: string[];
  createdBy?: string[];
  startDate?: string;
  endDate?: string;
}

export const activeWorkflowStatuses: readonly WorkflowStatus[] = ["draft", "queued", "running", "review"];
export const historicalWorkflowStatuses: readonly WorkflowStatus[] = ["completed", "archived", "cancelled", "failed"];

function boundary(value: string | undefined, end: boolean): number | undefined {
  if (value === undefined) return undefined;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!dateOnly && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) throw new Error("Invalid history date");
  const time = Date.parse(dateOnly ? `${value}T00:00:00.000Z` : value);
  if (!Number.isFinite(time) || (dateOnly && new Date(time).toISOString().slice(0, 10) !== value)) throw new Error("Invalid history date");
  return dateOnly && end ? time + 86_400_000 - 1 : time;
}

/** Date-only bounds use UTC and include the entire end day. */
export function filterWorkflowHistory(workflows: Workflow[], filter: WorkflowHistoryFilter): Workflow[] {
  const start = boundary(filter.startDate, false);
  const end = boundary(filter.endDate, true);
  if (start !== undefined && end !== undefined && start > end) throw new Error("Invalid history date range");
  return workflows.filter((workflow) => {
    if (filter.status && !filter.status.includes(workflow.status)) return false;
    if (filter.module && !filter.module.includes(workflow.module)) return false;
    if (filter.assignedIcv && !workflow.assignedIcvs.some((id) => filter.assignedIcv!.includes(id))) return false;
    if (filter.createdBy && (!workflow.createdBy || !filter.createdBy.includes(workflow.createdBy))) return false;
    if (start !== undefined || end !== undefined) {
      const created = Date.parse(workflow.createdAt);
      if (!Number.isFinite(created) || (start !== undefined && created < start) || (end !== undefined && created > end)) return false;
    }
    return true;
  });
}
