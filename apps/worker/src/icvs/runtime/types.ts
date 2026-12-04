export type ICVRole =
  | "marketplace"
  | "governance"
  | "simulation"
  | "reasoning"
  | "sports"
  | "science"
  | "legal"
  | "custom";

export interface ICV {
  id: string;
  name: string;
  role: ICVRole;
  version: string;
  objectives: string[];
  capabilities: string[];
  confidence: number;
  effectiveness: number;
  memoryIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Capability {
  id: string;
  name: string;
  domain: string;
  maturity: number;
}

/** A bounded observation used to update an ICV's measured performance. */
export interface ICVFeedback {
  icvId: string;
  effectiveness: number;
  /** Optional confidence assessment for this observation; remains distinct from effectiveness. */
  confidence?: number;
  memoryIds?: string[];
  observedAt?: string;
}

export type ICVLifecycleState = "registered" | "training" | "validated" | "certified" | "deployed" | "suspended";
export interface ICVRegistration extends ICV { state: ICVLifecycleState }
export interface ICVTask { id: string; objective: string; input: unknown; capability?: string }
export interface ICVExecutionResult { icvId: string; taskId: string; success: boolean; output?: unknown; durationMs: number; confidence: number }
