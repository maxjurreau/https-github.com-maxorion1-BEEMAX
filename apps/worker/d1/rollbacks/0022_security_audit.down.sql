CREATE TABLE IF NOT EXISTS _rollback_guard (ok INTEGER NOT NULL CHECK(ok=1));
DELETE FROM _rollback_guard;
INSERT INTO _rollback_guard SELECT CASE WHEN (SELECT COUNT(*) FROM authorization_audit)=0 AND (SELECT COUNT(*) FROM security_audit)=0 AND (SELECT COUNT(*) FROM security_alerts)=0 THEN 1 ELSE 0 END;
DROP TABLE _rollback_guard;
DROP TRIGGER IF EXISTS security_alert_lifecycle;
DROP TABLE security_alerts;
DROP TABLE security_audit;
DROP TABLE authorization_audit;
DELETE FROM d1_migrations WHERE name='0022_security_audit.sql';
