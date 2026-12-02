-- PostgreSQL bootstrap schema. Existing D1/SQLite storage remains separate.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS simulation_runs (
    run_id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    institute_record_id TEXT,
    domain TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'aborted', 'failed')),
    replay_artifact_uri TEXT,
    metrics_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_sim_runs_entity
    ON simulation_runs (domain, entity_type, entity_id, created_at DESC);

CREATE TABLE IF NOT EXISTS icv_attestations (
    attestation_id TEXT PRIMARY KEY,
    run_id TEXT REFERENCES simulation_runs(run_id) ON DELETE RESTRICT,
    institute_record_id TEXT,
    icv_id TEXT NOT NULL,
    domain TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    verdict TEXT NOT NULL CHECK (verdict IN ('passed', 'failed', 'conditional')),
    score NUMERIC(6, 4) NOT NULL CHECK (score >= 0.0 AND score <= 1.0),
    evidence_uri TEXT,
    rubric_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_icv_attestations_run ON icv_attestations (run_id);

CREATE TABLE IF NOT EXISTS feedback_summaries (
    summary_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    window_key TEXT NOT NULL,
    latest_run_id TEXT REFERENCES simulation_runs(run_id) ON DELETE RESTRICT,
    latest_attestation_id TEXT REFERENCES icv_attestations(attestation_id) ON DELETE RESTRICT,
    sample_count INTEGER NOT NULL DEFAULT 0 CHECK (sample_count >= 0),
    avg_score NUMERIC(6, 4) NOT NULL DEFAULT 0.0 CHECK (avg_score >= 0.0 AND avg_score <= 1.0),
    summary_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (domain, entity_type, entity_id, window_key)
);

CREATE TABLE IF NOT EXISTS real_outcomes (
    outcome_id TEXT PRIMARY KEY,
    source_system TEXT NOT NULL,
    correlation_id TEXT NOT NULL,
    run_id TEXT REFERENCES simulation_runs(run_id) ON DELETE RESTRICT,
    attestation_id TEXT REFERENCES icv_attestations(attestation_id) ON DELETE RESTRICT,
    domain TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    verification_status TEXT NOT NULL CHECK (verification_status IN ('pending', 'verified', 'disputed', 'rejected')),
    observed_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    delta_from_sim JSONB NOT NULL DEFAULT '{}'::jsonb,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_real_outcomes_verification
    ON real_outcomes (verification_status, created_at DESC);

CREATE TABLE IF NOT EXISTS event_log (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    schema_version TEXT NOT NULL DEFAULT '1.0.0',
    producer TEXT NOT NULL,
    correlation_id TEXT NOT NULL,
    causation_id TEXT,
    idempotency_key TEXT NOT NULL UNIQUE,
    subject_domain TEXT NOT NULL,
    subject_entity_type TEXT NOT NULL,
    subject_entity_id TEXT NOT NULL,
    lineage JSONB NOT NULL DEFAULT '{}'::jsonb,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_event_log_correlation ON event_log (correlation_id, occurred_at ASC);
CREATE INDEX IF NOT EXISTS idx_event_log_simulation_lineage ON event_log ((lineage ->> 'simulation_run_id'));
CREATE INDEX IF NOT EXISTS idx_event_log_attestation_lineage ON event_log ((lineage ->> 'attestation_id'));
CREATE INDEX IF NOT EXISTS idx_event_log_outcome_lineage ON event_log ((lineage ->> 'outcome_id'));

CREATE TABLE IF NOT EXISTS outbox_events (
    outbox_id BIGSERIAL PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES event_log(event_id) ON DELETE RESTRICT,
    topic TEXT NOT NULL,
    partition_key TEXT NOT NULL,
    envelope JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'failed', 'dead_letter')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    max_attempts INTEGER NOT NULL DEFAULT 8 CHECK (max_attempts > 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at TIMESTAMPTZ,
    UNIQUE (event_id, topic)
);
CREATE INDEX IF NOT EXISTS idx_outbox_poll ON outbox_events (status, next_attempt_at ASC, outbox_id ASC)
    WHERE status IN ('pending', 'failed');

CREATE OR REPLACE FUNCTION max_core_reject_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'event_log is append-only';
END;
$$;
DROP TRIGGER IF EXISTS max_core_event_immutable ON event_log;
CREATE TRIGGER max_core_event_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON event_log
    FOR EACH STATEMENT EXECUTE FUNCTION max_core_reject_event_mutation();

CREATE OR REPLACE FUNCTION max_core_protect_lineage() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE field TEXT;
BEGIN
    FOREACH field IN ARRAY TG_ARGV LOOP
        IF to_jsonb(OLD) -> field IS DISTINCT FROM to_jsonb(NEW) -> field THEN
            RAISE EXCEPTION 'lineage field % is immutable', field;
        END IF;
    END LOOP;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS max_core_simulation_lineage ON simulation_runs;
CREATE TRIGGER max_core_simulation_lineage BEFORE UPDATE ON simulation_runs FOR EACH ROW
    EXECUTE FUNCTION max_core_protect_lineage('run_id', 'scenario_id', 'institute_record_id', 'domain', 'entity_type', 'entity_id');
DROP TRIGGER IF EXISTS max_core_attestation_lineage ON icv_attestations;
CREATE TRIGGER max_core_attestation_lineage BEFORE UPDATE ON icv_attestations FOR EACH ROW
    EXECUTE FUNCTION max_core_protect_lineage('attestation_id', 'run_id', 'institute_record_id', 'icv_id', 'domain', 'entity_id');
DROP TRIGGER IF EXISTS max_core_outcome_lineage ON real_outcomes;
CREATE TRIGGER max_core_outcome_lineage BEFORE UPDATE ON real_outcomes FOR EACH ROW
    EXECUTE FUNCTION max_core_protect_lineage('outcome_id', 'correlation_id', 'run_id', 'attestation_id', 'domain', 'entity_id');

CREATE OR REPLACE FUNCTION max_core_protect_referenced_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM event_log WHERE lineage ->> TG_ARGV[0] = to_jsonb(OLD) ->> TG_ARGV[1]) THEN
        RAISE EXCEPTION 'evidence referenced by event_log cannot be deleted';
    END IF;
    RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS max_core_simulation_referenced ON simulation_runs;
CREATE TRIGGER max_core_simulation_referenced BEFORE DELETE ON simulation_runs FOR EACH ROW
    EXECUTE FUNCTION max_core_protect_referenced_evidence('simulation_run_id', 'run_id');
DROP TRIGGER IF EXISTS max_core_attestation_referenced ON icv_attestations;
CREATE TRIGGER max_core_attestation_referenced BEFORE DELETE ON icv_attestations FOR EACH ROW
    EXECUTE FUNCTION max_core_protect_referenced_evidence('attestation_id', 'attestation_id');
DROP TRIGGER IF EXISTS max_core_outcome_referenced ON real_outcomes;
CREATE TRIGGER max_core_outcome_referenced BEFORE DELETE ON real_outcomes FOR EACH ROW
    EXECUTE FUNCTION max_core_protect_referenced_evidence('outcome_id', 'outcome_id');
COMMIT;
