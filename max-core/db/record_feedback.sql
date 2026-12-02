-- Apply after schema.sql. Invoke within the caller's transaction.
BEGIN;
CREATE OR REPLACE FUNCTION max_core_record_feedback(
    p_domain TEXT, p_entity_type TEXT, p_entity_id TEXT, p_window_key TEXT,
    p_run_id TEXT, p_attestation_id TEXT, p_score NUMERIC, p_summary JSONB,
    p_event_id TEXT, p_correlation_id TEXT, p_idempotency_key TEXT
) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
    saved event_log%ROWTYPE;
    source_lineage JSONB;
    event_payload JSONB;
BEGIN
    IF p_domain IS NULL OR p_entity_type IS NULL OR p_entity_id IS NULL OR p_window_key IS NULL
       OR p_run_id IS NULL OR p_attestation_id IS NULL OR p_event_id IS NULL
       OR p_correlation_id IS NULL OR p_idempotency_key IS NULL
       OR btrim(p_domain) = '' OR btrim(p_entity_type) = '' OR btrim(p_entity_id) = ''
       OR btrim(p_window_key) = '' OR btrim(p_event_id) = '' OR btrim(p_correlation_id) = ''
       OR btrim(p_idempotency_key) = '' OR p_score IS NULL OR p_score < 0 OR p_score > 1
       OR p_summary IS NULL OR jsonb_typeof(p_summary) <> 'object' THEN
        RAISE EXCEPTION 'invalid feedback input';
    END IF;

    SELECT jsonb_strip_nulls(jsonb_build_object('institute_record_id', r.institute_record_id,
           'simulation_run_id', r.run_id, 'attestation_id', a.attestation_id))
      INTO source_lineage
      FROM simulation_runs r JOIN icv_attestations a ON a.run_id = r.run_id
     WHERE r.run_id = p_run_id AND a.attestation_id = p_attestation_id
       AND r.domain = p_domain AND r.entity_type = p_entity_type AND r.entity_id = p_entity_id
       AND a.domain = p_domain AND a.entity_id = p_entity_id AND r.status = 'completed'
       AND a.institute_record_id IS NOT DISTINCT FROM r.institute_record_id AND a.score = p_score;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'feedback references do not match the subject';
    END IF;
    event_payload := jsonb_build_object('window_key', p_window_key, 'sample_score', p_score,
                                        'summary_patch', p_summary);

    -- Reserve the key before changing state: a retry must not increment the summary.
    INSERT INTO event_log (event_id, event_type, producer, correlation_id, idempotency_key,
                           subject_domain, subject_entity_type, subject_entity_id, lineage, payload)
    VALUES (p_event_id, 'feedback.summary.updated', 'max-core.feedback', p_correlation_id, p_idempotency_key,
            p_domain, p_entity_type, p_entity_id, source_lineage, event_payload)
    ON CONFLICT DO NOTHING RETURNING * INTO saved;
    IF NOT FOUND THEN
        SELECT * INTO saved FROM event_log WHERE idempotency_key = p_idempotency_key;
        IF NOT FOUND OR saved.event_id <> p_event_id OR saved.event_type <> 'feedback.summary.updated'
           OR saved.producer <> 'max-core.feedback' OR saved.correlation_id <> p_correlation_id
           OR saved.subject_domain <> p_domain OR saved.subject_entity_type <> p_entity_type
           OR saved.subject_entity_id <> p_entity_id OR saved.lineage <> source_lineage
           OR saved.payload <> event_payload THEN
            RAISE EXCEPTION 'idempotency key reused with different feedback';
        END IF;
        RETURN FALSE;
    END IF;

    INSERT INTO feedback_summaries (domain, entity_type, entity_id, window_key, latest_run_id,
                                    latest_attestation_id, sample_count, avg_score, summary_payload, version)
    VALUES (p_domain, p_entity_type, p_entity_id, p_window_key, p_run_id, p_attestation_id, 1, p_score, p_summary, 1)
    ON CONFLICT (domain, entity_type, entity_id, window_key) DO UPDATE SET
        latest_run_id = EXCLUDED.latest_run_id,
        latest_attestation_id = EXCLUDED.latest_attestation_id,
        avg_score = ROUND(((feedback_summaries.avg_score * feedback_summaries.sample_count) + EXCLUDED.avg_score)
                           / (feedback_summaries.sample_count + 1), 4),
        sample_count = feedback_summaries.sample_count + 1,
        summary_payload = feedback_summaries.summary_payload || EXCLUDED.summary_payload,
        version = feedback_summaries.version + 1,
        updated_at = NOW();

    INSERT INTO outbox_events (event_id, topic, partition_key, envelope)
    VALUES (saved.event_id, 'max-core.feedback', saved.subject_entity_id,
        jsonb_build_object('event_id', saved.event_id, 'event_type', saved.event_type,
            'schema_version', saved.schema_version, 'occurred_at', saved.occurred_at, 'producer', saved.producer,
            'correlation_id', saved.correlation_id, 'causation_id', saved.causation_id,
            'idempotency_key', saved.idempotency_key,
            'subject', jsonb_build_object('domain', saved.subject_domain, 'entity_type', saved.subject_entity_type,
                                           'entity_id', saved.subject_entity_id),
            'lineage', saved.lineage, 'payload', saved.payload));
    RETURN TRUE;
END;
$$;
COMMIT;
