<!-- coderabbit-ai-generated:v1 -->

# PostgreSQL feedback storage

`db/schema.sql` defines PostgreSQL tables for simulation runs, ICV attestations, feedback summaries, real outcomes, an append-only event log and an outbox. `db/record_feedback.sql` defines a transaction-safe feedback writer. These files are a storage foundation: the current MAX-CORE and Cloudflare Worker do not connect to them. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:48c1990b3694157b5bb482af6678d6f75778e6ca336758e456104c448c414de1 -->

The SQL does not replace the D1/SQLite sync schema, provide authentication or tenant isolation, or verify outcomes. Run the relay separately from the Worker with database privileges limited to reading and updating the outbox.

<!-- /coderabbit-ai-generated:v1 -->

For an isolated PostgreSQL database, from the repository root:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f max-core/db/schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f max-core/db/record_feedback.sql
```

The scripts create missing objects and may be reapplied to the same initial schema. `CREATE TABLE IF NOT EXISTS` does not migrate, validate or repair existing tables. Plan and test a versioned migration before applying them to a database with existing objects. Provision PostgreSQL and review roles, extensions, retention, backups and restore separately.

## Atomic feedback

The database caller must first create a completed simulation run and its corresponding attestation with matching subject, Institute ID and score. Invoke `max_core_record_feedback(domain, entity_type, entity_id, window_key, run_id, attestation_id, score, summary_patch, event_id, correlation_id, idempotency_key)` inside the caller's transaction. The function inserts the event before updating the summary and adding its outbox entry. A failure rolls back the entire invocation with the caller's transaction. A repeated identical key returns `false` without changing the summary or adding another outbox item; a key reused for different content raises an error. A new write returns `true`.

The event payload records the incoming score and summary patch; the current aggregate is in `feedback_summaries`. The running average is rounded to four decimals after each update. `window_key` identifies a bucket: using a name such as `rolling_20` does not implement eviction or a 20-sample sliding window. The outbox permits one entry per event and topic. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3bfdb98cbbd0ed926af03d32503c34369ab92d6be624f4f814ae4a2b82cc4bd5 -->

The relay below claims entries, schedules retries, and sends exhausted entries to the dead letter state.

<!-- /coderabbit-ai-generated:v1 -->

## Lineage and audit

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:907cc1997bcfae1e5bdad6a06ba3ecc67a2df68e3552ebb6390b5b5296ce84a4 -->

The existing architecture requires immutable lineage and decision history. Referenced runs, attestations and events therefore use restricted deletes, rather than clearing their foreign keys. Lineage columns on runs, attestations and outcomes cannot be reassigned, and update, delete and truncate operations on `event_log` are rejected. Nullable lineage fields must be set when records are created if they are needed later. Corrections require new linked records. Database owners can change triggers and grants, so configure and audit application privileges as well. Deletion triggers also check event-log JSON lineage references. Those JSON references are not foreign keys: writers outside the feedback function must validate and lock referenced records transactionally to prevent races with deletion.

<!-- /coderabbit-ai-generated:v1 -->

The schema permits outcome verification status to change; a status value alone does not establish independent verification or permission to use an outcome for training. Evidence, role checks and separate approval remain host responsibilities.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:2a718da55598bf5b6e7508bce9aede1b55cd9e261e170600414d2016577c5a9d -->

## Run the outbox relay

With the schema applied to a disposable database, install `max-core/workers/requirements.txt` in a Python 3.11+ virtual environment and set `MAX_CORE_DATABASE_URL` to that database's connection string. From the repository root:

```sh
python max-core/workers/outbox_relay.py --stdout
```

Stdout mode prints the full envelope and marks the row published after a successful write. Use it only with test data. To run against a broker, inject a publisher implementing `EventPublisher` and have it return only after the destination acknowledges the event. No broker is configured by the CLI. SIGINT and SIGTERM stop polling after the current attempt.

The relay claims one ready row at a time with `FOR UPDATE SKIP LOCKED` and commits before calling the publisher. While a claim is active, `next_attempt_at` holds its lease deadline; after a failed attempt it holds the retry deadline. The attempt number prevents an expired worker from changing a newer claim. Exponential backoff delays failures, and exhausted rows move to `dead_letter`, including when the final claim expires without a recorded acknowledgement. Keep a publisher's timeout below its lease and make its requests cancellation aware.

Delivery can repeat if a broker accepts an event before the worker records success or a claim expires during delivery. Deduplicate using the stable envelope event ID (scoped to the destination or topic). The relay does not guarantee order within a partition. Monitor dead letters separately.

## Local verification

<!-- /coderabbit-ai-generated:v1 -->

With PostgreSQL server binaries on PATH, run `python3 max-core/db/test_postgres.py`. The test starts and stops its own temporary socket-only cluster and exercises schema reapplication, retry and concurrency, rollback on outbox failure, and immutable lineage. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f329c16c6bd0348d92bc5cd0b344711a6c682d637e0c56a61ab4d2ec5991531c -->

It does not contact a production database. With the relay requirements installed, run `PYTHONPATH=max-core python -m unittest discover -s max-core/db` to also test competing workers, retry, lease expiry, stale claims and dead letters against the same disposable cluster setup.

<!-- /coderabbit-ai-generated:v1 -->
