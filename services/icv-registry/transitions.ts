import type { IcvAdministrativeStatus, IcvAssignment } from "./types.js";
export const icvTransitions: Readonly<Record<IcvAdministrativeStatus, readonly IcvAdministrativeStatus[]>> = {
  inactive: ["active"], active: ["suspended", "archived"], suspended: ["active", "archived"], archived: [],
};
export const assignmentTransitions: Readonly<Record<IcvAssignment["status"], readonly IcvAssignment["status"][]>> = {
  assigned: ["accepted"], accepted: ["running"], running: ["completed", "failed"], failed: ["assigned"], completed: [],
};
export function validateIcvTransition(current: string, next: string): boolean {
  return Object.hasOwn(icvTransitions, current) && (icvTransitions[current as IcvAdministrativeStatus] as readonly string[]).includes(next);
}
export function validateAssignmentTransition(current: string, next: string): boolean {
  return Object.hasOwn(assignmentTransitions, current) && (assignmentTransitions[current as IcvAssignment["status"]] as readonly string[]).includes(next);
}
