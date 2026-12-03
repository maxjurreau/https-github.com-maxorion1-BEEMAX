-- Administrative registrations are not evidence of a running or certified ICV.
CREATE TABLE icv_registry (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160),
  role TEXT NOT NULL CHECK(length(trim(role)) BETWEEN 1 AND 120),
  domain TEXT NOT NULL CHECK(length(trim(domain)) BETWEEN 1 AND 120),
  status TEXT NOT NULL CHECK(status IN ('inactive','active','suspended','archived')),
  supervisor TEXT,
  description TEXT,
  permissions TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(permissions) AND json_type(permissions)='array'),
  memory_scopes TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(memory_scopes) AND json_type(memory_scopes)='array'),
  tool_access TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(tool_access) AND json_type(tool_access)='array'),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  notes TEXT
);
CREATE INDEX idx_icv_role ON icv_registry(role);
CREATE INDEX idx_icv_domain ON icv_registry(domain);
CREATE INDEX idx_icv_status ON icv_registry(status);
CREATE TABLE icv_lifecycle_events (
  id TEXT PRIMARY KEY,
  icv_id TEXT NOT NULL REFERENCES icv_registry(id),
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_icv_lifecycle_icv ON icv_lifecycle_events(icv_id);
CREATE INDEX idx_icv_lifecycle_created ON icv_lifecycle_events(created_at DESC);
CREATE TRIGGER icv_lifecycle_create AFTER INSERT ON icv_registry BEGIN
  INSERT INTO icv_lifecycle_events(id,icv_id,previous_status,new_status,actor,notes,created_at)
  VALUES(lower(hex(randomblob(16))),NEW.id,NULL,NEW.status,NEW.updated_by,NEW.notes,NEW.updated_at);
END;
CREATE TRIGGER icv_lifecycle_guard BEFORE UPDATE OF status ON icv_registry
WHEN OLD.status != NEW.status AND NOT (
  (OLD.status='inactive' AND NEW.status='active') OR
  (OLD.status='active' AND NEW.status IN ('suspended','archived')) OR
  (OLD.status='suspended' AND NEW.status IN ('active','archived'))
) BEGIN SELECT RAISE(ABORT,'invalid ICV administrative transition'); END;
CREATE TRIGGER icv_lifecycle_update AFTER UPDATE OF status ON icv_registry WHEN OLD.status != NEW.status BEGIN
  INSERT INTO icv_lifecycle_events(id,icv_id,previous_status,new_status,actor,notes,created_at)
  VALUES(lower(hex(randomblob(16))),NEW.id,OLD.status,NEW.status,NEW.updated_by,NEW.notes,NEW.updated_at);
END;
CREATE TABLE icv_assignments (
  id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL REFERENCES workflows(workflow_id),
  icv_id TEXT NOT NULL REFERENCES icv_registry(id),
  status TEXT NOT NULL CHECK(status IN ('assigned','accepted','running','completed','failed')),
  assigned_by TEXT NOT NULL,
  assigned_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX idx_assignment_workflow ON icv_assignments(workflow_id);
CREATE INDEX idx_assignment_icv ON icv_assignments(icv_id);
CREATE INDEX idx_assignment_status ON icv_assignments(status);
-- Only an active registration can be assigned. It does not imply task execution.
CREATE TRIGGER icv_assignment_guard BEFORE INSERT ON icv_assignments
WHEN NEW.status != 'assigned' OR NOT EXISTS (SELECT 1 FROM icv_registry WHERE id=NEW.icv_id AND status='active')
BEGIN SELECT RAISE(ABORT,'ICV is not active'); END;

CREATE TRIGGER icv_assignment_transition_guard BEFORE UPDATE OF status ON icv_assignments
WHEN OLD.status != NEW.status AND NOT (
  (OLD.status='assigned' AND NEW.status='accepted') OR
  (OLD.status='accepted' AND NEW.status='running') OR
  (OLD.status='running' AND NEW.status IN ('completed','failed')) OR
  (OLD.status='failed' AND NEW.status='assigned')
) BEGIN SELECT RAISE(ABORT,'invalid ICV assignment transition'); END;
CREATE TRIGGER icv_assignment_readiness_guard BEFORE UPDATE OF status ON icv_assignments
WHEN OLD.status != NEW.status AND (
  (NEW.status IN ('assigned','accepted','running') AND NOT EXISTS (SELECT 1 FROM icv_registry WHERE id=NEW.icv_id AND status='active')) OR
  (NEW.status='running' AND NOT EXISTS (SELECT 1 FROM workflows WHERE workflow_id=NEW.workflow_id AND status='running'))
) BEGIN SELECT RAISE(ABORT,'ICV or workflow is not ready'); END;
CREATE TRIGGER icv_assignment_identity_guard BEFORE UPDATE OF id,workflow_id,icv_id,assigned_by,assigned_at ON icv_assignments
WHEN OLD.id != NEW.id OR OLD.workflow_id != NEW.workflow_id OR OLD.icv_id != NEW.icv_id OR OLD.assigned_by != NEW.assigned_by OR OLD.assigned_at != NEW.assigned_at
BEGIN SELECT RAISE(ABORT,'assignment identity is immutable'); END;
CREATE TRIGGER icv_archived_immutable BEFORE UPDATE ON icv_registry WHEN OLD.status='archived'
BEGIN SELECT RAISE(ABORT,'archived ICV registration is immutable'); END;
CREATE TRIGGER icv_assignment_completed_immutable BEFORE UPDATE ON icv_assignments WHEN OLD.status='completed'
BEGIN SELECT RAISE(ABORT,'completed ICV assignment is immutable'); END;
