import type { Escalation, EscalationAlert } from "./escalation-service.js";
import type { EscalationRepository } from "./escalation-worker.js";

/** One D1 insert atomically verifies alert state, deduplicates and records its audit event. */
export class D1EscalationRepository implements EscalationRepository {
  constructor(private readonly db: D1Database) {}
  async listOpen(): Promise<EscalationAlert[]> {
    const result = await this.db.prepare(`SELECT a.id,a.category,a.severity,a.status,a.first_seen AS createdAt FROM security_alerts a
      WHERE a.status IN ('open','acknowledged','investigating') AND NOT EXISTS
      (SELECT 1 FROM security_escalations e WHERE e.alert_id=a.id AND e.policy_id=a.category)
      ORDER BY a.first_seen,a.id LIMIT 500`).all<EscalationAlert>();
    return result.results;
  }
  async createOnce(escalation: Escalation): Promise<boolean> {
    const row = await this.db.prepare(`INSERT INTO security_escalations(id,alert_id,severity,escalated_to_role,policy_id,reason,created_at)
      SELECT ?,id,severity,?,category,?,? FROM security_alerts
      WHERE id=? AND category=? AND severity=? AND status IN ('open','acknowledged','investigating')
      ON CONFLICT(alert_id,policy_id) DO NOTHING RETURNING id`)
      .bind(crypto.randomUUID(), escalation.assignedTo, "Alert exceeded its escalation SLA", escalation.createdAt,
        escalation.alertId, escalation.policyId, escalation.severity).first<{ id: string }>();
    return row !== null;
  }
}
