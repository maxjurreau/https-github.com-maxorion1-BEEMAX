import type { EscalationPolicies } from "./escalation-policies.js";

export interface EscalationAlert { id: string; category: string; severity: string; status: string; createdAt: string }
export interface Escalation { key: string; alertId: string; policyId: string; severity: string; assignedTo: "governor"; createdAt: string }

export function escalationFor(alert: EscalationAlert, policies: EscalationPolicies, now: Date): Escalation | undefined {
  if (!alert || !/^[\w-]{1,120}$/.test(alert.id) || !["open", "acknowledged", "investigating"].includes(alert.status) ||
      !["warning", "critical"].includes(alert.severity) || typeof alert.category !== "string" || !Object.hasOwn(policies, alert.category)) return;
  const delay = policies[alert.category]?.escalateAfterMinutes;
  const created = Date.parse(alert.createdAt), time = now.getTime();
  if (typeof delay !== "number" || !Number.isFinite(delay) || delay < 0 || !Number.isFinite(created) || !Number.isFinite(time) || created > time || time - created < delay * 60000) return;
  return { key: `escalation:${alert.id}:${alert.category}`, alertId: alert.id, policyId: alert.category, severity: alert.severity, assignedTo: "governor", createdAt: now.toISOString() };
}
