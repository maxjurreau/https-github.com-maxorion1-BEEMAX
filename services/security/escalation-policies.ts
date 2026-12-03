/** Thresholds must be explicitly configured before an escalation worker can run. */
export interface EscalationPolicy { escalateAfterMinutes: number }
export type EscalationPolicies = Readonly<Record<string, EscalationPolicy>>;
export const escalationPolicies: EscalationPolicies = {};
