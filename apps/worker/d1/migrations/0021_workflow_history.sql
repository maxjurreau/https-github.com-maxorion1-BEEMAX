-- A workflow state change and its history event are one SQLite statement.
CREATE TABLE workflows (
  workflow_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  module_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft','queued','running','review','completed','failed','cancelled','archived')),
  progress REAL NOT NULL CHECK (progress BETWEEN 0 AND 100),
  correlation_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  transition_reason TEXT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX idx_workflows_status ON workflows(status);
CREATE INDEX idx_workflows_module ON workflows(module_name);
CREATE INDEX idx_workflows_updated ON workflows(updated_at DESC);
CREATE INDEX idx_workflows_created ON workflows(created_at DESC, workflow_id DESC);

CREATE TABLE workflow_history (
  id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL REFERENCES workflows(workflow_id),
  correlation_id TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  module_name TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor TEXT NOT NULL,
  metadata TEXT NOT NULL CHECK (json_valid(metadata)),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_workflow_history_workflow ON workflow_history(workflow_id);
CREATE INDEX idx_workflow_history_status ON workflow_history(new_status);
CREATE INDEX idx_workflow_history_created ON workflow_history(created_at DESC);
CREATE INDEX idx_workflow_history_module ON workflow_history(module_name);
CREATE INDEX idx_workflow_history_correlation ON workflow_history(correlation_id);

CREATE TRIGGER workflow_history_create AFTER INSERT ON workflows BEGIN
  INSERT INTO workflow_history(id,workflow_id,correlation_id,workflow_name,module_name,previous_status,new_status,actor,metadata,created_at)
  VALUES(lower(hex(randomblob(16))),NEW.workflow_id,NEW.correlation_id,NEW.name,NEW.module_name,NULL,NEW.status,NEW.updated_by,json_object('progress',NEW.progress,'reason',NEW.transition_reason),NEW.updated_at);
END;
CREATE TRIGGER workflow_history_transition AFTER UPDATE OF status ON workflows WHEN OLD.status != NEW.status BEGIN
  INSERT INTO workflow_history(id,workflow_id,correlation_id,workflow_name,module_name,previous_status,new_status,actor,metadata,created_at)
  VALUES(lower(hex(randomblob(16))),NEW.workflow_id,NEW.correlation_id,NEW.name,NEW.module_name,OLD.status,NEW.status,NEW.updated_by,json_object('progress',NEW.progress,'reason',NEW.transition_reason),NEW.updated_at);
END;
