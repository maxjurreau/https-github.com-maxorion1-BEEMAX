import { api } from "./client";
import type { Workflow } from "../../../../runtime/workflow-engine/types";
import type { PagedWorkflowHistory, WorkflowHistoryRecord } from "../../../../services/workflow-history/workflow-history.types";
export type { Workflow, PagedWorkflowHistory, WorkflowHistoryRecord };
export interface WorkflowDetail { workflow: Workflow; transitions: WorkflowHistoryRecord[]; hasMore: boolean }
export interface SupervisedAssignment { assignmentId: string; workflowId: string; icvId: string; status: string; resultId: string | null; generatedText: string | null; summary: string | null; acceptedAt: string | null }
export const getWorkflowAssignments = (id: string, signal?: AbortSignal) => api<{ items: SupervisedAssignment[] }>(`/api/assignments?workflowId=${encodeURIComponent(id)}`, { signal });
export interface WorkflowPage { items: Workflow[]; hasMore: boolean; nextCursor: string | null }
export const getWorkflows = (cursor: string | null, signal?: AbortSignal) => {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  return api<WorkflowPage>(`/api/workflows${cursor ? `?${params}` : ""}`, { signal });
};
export const getWorkflowDetail = (id: string, signal?: AbortSignal) => api<WorkflowDetail>(`/api/workflows/history/${encodeURIComponent(id)}`, { signal });
export const getWorkflowHistory = (page: number, pageSize: number, signal?: AbortSignal, filters: { status?: string; module?: string } = {}) => {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (filters.status) params.set("status", filters.status);
  if (filters.module) params.set("module", filters.module);
  return api<PagedWorkflowHistory>(`/api/workflows/history?${params}`, { signal });
};
export const createWorkflow = (name: string) => api<Workflow>("/api/workflows/create", { method: "POST", body: JSON.stringify({ name, module: "max-sport", workflow: "report-generation" }) });
export const workflowAction = (id: string, action: "queue" | "requeue" | "cancel" | "archive", reason?: string) => api<{ success: boolean; workflowId: string; status: string }>(`/api/workflows/${action}/${encodeURIComponent(id)}`, { method: "POST", ...(action === "requeue" ? { body: JSON.stringify({ reason }) } : {}) });
