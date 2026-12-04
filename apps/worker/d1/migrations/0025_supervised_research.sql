-- One supervised research assignment per workflow. Registrations remain explicit.
CREATE TABLE icv_capabilities (
  icv_id TEXT NOT NULL REFERENCES icv_registry(id),
  capability TEXT NOT NULL,
  PRIMARY KEY (icv_id, capability)
);

CREATE TABLE supervised_research (
  workflow_id TEXT PRIMARY KEY REFERENCES workflows(workflow_id),
  selected_icv TEXT REFERENCES icv_registry(id),
  assignment_id TEXT UNIQUE REFERENCES icv_assignments(id),
  execution_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE workflow_results (
  result_id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL REFERENCES supervised_research(workflow_id),
  assignment_id TEXT NOT NULL UNIQUE REFERENCES icv_assignments(id),
  icv_id TEXT NOT NULL REFERENCES icv_registry(id),
  source_text TEXT NOT NULL,
  generated_text TEXT NOT NULL,
  summary TEXT,
  artifacts TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(artifacts) AND json_type(artifacts)='array'),
  metadata TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(metadata) AND json_type(metadata)='object'),
  accepted_by TEXT,
  created_at TEXT NOT NULL,
  accepted_at TEXT
);
CREATE INDEX idx_supervised_results_workflow ON workflow_results(workflow_id);

-- Batch statements use this empty table to abort if an optimistic state check fails.
CREATE TABLE supervised_transition_guard (ok INTEGER NOT NULL CHECK(ok=1));

-- Failed supervised attempts are reset only as part of the audited requeue transition.
CREATE TRIGGER supervised_requeue AFTER UPDATE OF status ON workflows
WHEN OLD.status='failed' AND NEW.status='queued' AND EXISTS (SELECT 1 FROM supervised_research WHERE workflow_id=NEW.workflow_id)
BEGIN
  UPDATE icv_assignments SET status='assigned' WHERE id=(SELECT assignment_id FROM supervised_research WHERE workflow_id=NEW.workflow_id) AND status='failed';
  UPDATE supervised_research SET execution_id=NULL WHERE workflow_id=NEW.workflow_id;
END;
