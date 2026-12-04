<!-- coderabbit-ai-generated:v1 -->

# Guarded rollback scripts

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5ea40ae97f1a40060b34a2adce652fb9012b5f1d476a0ce4729bcf6bb478bf23 -->

The scripts cover migrations 0021–0025 only.

<!-- /coderabbit-ai-generated:v1 --> They are outside the forward migrations directory and never run automatically. Migrations 0001–0020 do not have verified down scripts.

Stop all writers and retain a verified backup before using these scripts. Apply them in descending order, after rolling back the application to code compatible with the target schema. Each script aborts if its relevant tables contain data, including evidence that would otherwise be lost. They remove the matching `d1_migrations` entry only after the schema changes; a later Wrangler migration can reapply it.

These scripts are administrative recovery tools, not a substitute for backup and restore. An interrupted multi-statement rollback can leave a partial schema and requires inspection and recovery. A failed guard can leave the empty `_rollback_guard` helper table; retrying a script reuses it. Never remove operational history to satisfy a guard.
