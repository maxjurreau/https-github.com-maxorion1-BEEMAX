CREATE TABLE authorization_audit (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  role TEXT,
  resource TEXT NOT NULL,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  ip_address TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_auth_audit_user ON authorization_audit(user_id);
CREATE INDEX idx_auth_audit_created ON authorization_audit(created_at DESC);
CREATE INDEX idx_auth_audit_resource ON authorization_audit(resource);
CREATE TABLE security_audit (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  actor TEXT,
  role TEXT,
  resource TEXT,
  details TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_security_audit_type ON security_audit(event_type);
CREATE INDEX idx_security_audit_created ON security_audit(created_at DESC);
CREATE TABLE security_alerts (
  id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('warning','critical')),
  count INTEGER NOT NULL,
  event_count INTEGER NOT NULL,
  threshold INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','investigating','resolved','archived')),
  assigned_to TEXT,
  assigned_by TEXT,
  assigned_at TEXT,
  notes TEXT,
  updated_by TEXT,
  updated_at TEXT,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  cooldown_until TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX idx_security_alerts_recent ON security_alerts(fingerprint,cooldown_until DESC);

CREATE TRIGGER security_alert_lifecycle AFTER UPDATE OF status,assigned_to ON security_alerts
WHEN OLD.status != NEW.status OR OLD.assigned_to IS NOT NEW.assigned_to BEGIN
  INSERT INTO security_audit(id,event_type,actor,role,resource,details,created_at)
  VALUES(lower(hex(randomblob(16))),'alert_update',NEW.updated_by,'Governor',NEW.category,json_object('status',NEW.status,'notes',NEW.notes,'assignedTo',NEW.assigned_to),NEW.updated_at);
END;
