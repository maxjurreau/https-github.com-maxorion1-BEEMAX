/** Administrative status does not describe execution, certification, availability or health. */
export type IcvAdministrativeStatus = "inactive" | "active" | "suspended" | "archived";
export interface IcvRegistration {
  id: string;
  name: string;
  role: string;
  domain: string;
  status: IcvAdministrativeStatus;
  supervisor: string | null;
  description: string | null;
  permissions: string[];
  memoryScopes: string[];
  toolAccess: string[];
  createdAt: string;
  updatedAt: string;
}
export interface IcvAssignment {
  id: string;
  workflowId: string;
  icvId: string;
  status: "assigned" | "accepted" | "running" | "completed" | "failed";
  assignedBy: string;
  assignedAt: string;
  completedAt: string | null;
}
