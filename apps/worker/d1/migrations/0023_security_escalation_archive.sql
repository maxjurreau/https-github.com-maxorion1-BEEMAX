CREATE TABLE security_escalations (
  id TEXT PRIMARY KEY,
  alert_id TEXT NOT NULL REFERENCES security_alerts(id),
  severity TEXT NOT NULL,
  escalated_to_role TEXT NOT NULL,
  policy_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(alert_id, policy_id)
);
CREATE INDEX idx_security_escalations_created ON security_escalations(created_at DESC);
CREATE TRIGGER security_escalation_audit AFTER INSERT ON security_escalations BEGIN
  INSERT INTO security_audit(id,event_type,actor,role,resource,details,created_at)
  VALUES(lower(hex(randomblob(16))),'alert_escalated','system',NULL,NEW.policy_id,NEW.alert_id,NEW.created_at);
END;
CREATE TABLE workflow_history_archive (
  id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  module_name TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor TEXT,
  metadata TEXT,
  archived_at TEXT NOT NULL,
  original_created_at TEXT NOT NULL
);
CREATE INDEX idx_workflow_history_archive_workflow ON workflow_history_archive(workflow_id,original_created_at);
CREATE INDEX idx_security_alerts_status ON security_alerts(status);
CREATE INDEX idx_security_alerts_category ON security_alerts(category);
CREATE INDEX idx_security_alerts_last_seen ON security_alerts(last_seen DESC);
ALTER TABLE security_alerts ADD COLUMN acknowledged_at TEXT;
ALTER TABLE security_alerts ADD COLUMN archived_at TEXT;
ALTER TABLE security_alerts ADD COLUMN created_at TEXT;
UPDATE security_alerts SET created_at=first_seen WHERE created_at IS NULL;
