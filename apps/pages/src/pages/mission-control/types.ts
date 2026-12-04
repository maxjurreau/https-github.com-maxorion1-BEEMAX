import type { Workflow } from "../../../../../runtime/workflow-engine/types";

export interface RegistryEntry { id: string; name?: string; status: string; dependencies?: string[]; health?: { status: string } }
export interface WorkflowDeclaration { id: string; status: string; sequence: string[] }
export interface RegistrySnapshot { modules: RegistryEntry[]; icvs: RegistryEntry[]; workflows: WorkflowDeclaration[]; topology: DeclaredTopology }
export interface DeclaredTopology { version: string; nodes: TopologyNode[]; edges: TopologyEdge[] }
// Component contracts describe future observations; declarations alone cannot supply health or task counts.
export interface TopologyNode { id: string; type: "constitutional" | "knowledge" | "intelligence" | "simulation" | "compute" | "governance" | "economics" | "communication" | "execution" | "domain" | "infrastructure" | "platform"; status: "healthy" | "warning" | "error" | "offline" | "unknown" }
export interface TopologyEdge { from: string; to: string; type: "depends_on" | "feeds" | "governs" | "executes" | "simulates" | "routes" }
export interface TopologyPanelProps { topology: DeclaredTopology; selectedNode?: string }
export interface WorkflowPanelProps { workflows: Workflow[]; onOpenWorkflow: (id: string) => void }
export interface HistoricalWorkflowPanelProps { workflows: Workflow[]; onOpenWorkflow: (id: string) => void }
export interface EcosystemMetrics { modules: number | null; activeIcvs: number | null; workflowsRunning: number | null; alerts: number | null }
export interface IcvOperation { id: string; role: string; domain: string; status: "idle" | "assigned" | "running" | "failed" | "unknown"; activeWorkflow?: string }
export interface IcvStatus { id: string; name: string; status: "idle" | "assigned" | "running" | "waiting" | "complete" | "failed" | "unknown"; domain: string; activeTasks: number | null }
export interface IcvOperationsPanelProps { icvs: IcvStatus[] }
export interface GovernanceItem { id: string; title: string; type: "module" | "role" | "policy"; status: "pending" | "approved" | "rejected" }
export interface RouteResult {
  requestId: string;
  data: { intent: { name: string; domain: string; action: string; confidence: number | null } | null;
    routing: { target_module: string; target_icv: string[]; workflow: string } | null;
    response: { status: string; correlation_id: string; execution_path: unknown[] } };
}
