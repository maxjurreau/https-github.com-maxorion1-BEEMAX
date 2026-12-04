/** Workflow records represent reported task state, not proof of execution. */
export type WorkflowStatus = "draft" | "queued" | "running" | "review" | "completed" | "failed" | "cancelled" | "archived";
export type WorkflowStepStatus = "pending" | "running" | "complete" | "failed";

export interface WorkflowStep {
  id: string;
  name: string;
  assignedIcv: string;
  status: WorkflowStepStatus;
  startedAt?: string;
  completedAt?: string;
}

export interface FailedWorkflowAttempt { status: "failed"; progress: number; steps: WorkflowStep[] }

export interface Workflow {
  workflowId: string;
  name: string;
  module: string;
  type?: "research";
  status: WorkflowStatus;
  progress: number;
  assignedIcvs: string[];
  steps: WorkflowStep[];
  createdAt: string;
  correlationId: string;
  createdBy?: string;
  completedAt?: string;
  failedAttempts?: FailedWorkflowAttempt[];
  archivedFrom?: "completed" | "cancelled";
}

/** Versions allow adapters to reject concurrent overwrites. */
export interface StoredWorkflow { workflow: Workflow; revision: number }
export interface WorkflowStore {
  get(id: string): Promise<StoredWorkflow | undefined>;
  create(workflow: Workflow): Promise<boolean>;
  replace(id: string, expectedRevision: number, workflow: Workflow): Promise<boolean>;
  list(): Promise<StoredWorkflow[]>;
}
