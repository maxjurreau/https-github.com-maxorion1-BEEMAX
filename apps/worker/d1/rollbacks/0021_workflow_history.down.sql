CREATE TABLE IF NOT EXISTS _rollback_guard (ok INTEGER NOT NULL CHECK(ok=1));
DELETE FROM _rollback_guard;
INSERT INTO _rollback_guard SELECT CASE WHEN (SELECT COUNT(*) FROM workflows)=0 AND (SELECT COUNT(*) FROM workflow_history)=0 THEN 1 ELSE 0 END;
DROP TABLE _rollback_guard;
DROP TRIGGER IF EXISTS workflow_history_transition;
DROP TRIGGER IF EXISTS workflow_history_create;
DROP TABLE workflow_history;
DROP TABLE workflows;
DELETE FROM d1_migrations WHERE name='0021_workflow_history.sql';
