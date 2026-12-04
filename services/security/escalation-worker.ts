import { escalationFor, type Escalation, type EscalationAlert } from "./escalation-service.js";
import type { EscalationPolicies } from "./escalation-policies.js";

/** createOnce must atomically check the alert is open and record the queue assignment and audit event. */
export interface EscalationRepository {
  listOpen(): Promise<EscalationAlert[]>;
  createOnce(escalation: Escalation): Promise<boolean>;
}
export async function runEscalationWorker(repository: EscalationRepository, policies: EscalationPolicies, now = new Date()) {
  let created = 0, errors = 0;
  for (const alert of await repository.listOpen()) {
    const escalation = escalationFor(alert, policies, now);
    if (!escalation) continue;
    try { if (await repository.createOnce(escalation)) created++; }
    catch { errors++; }
  }
  return { created, errors };
}
