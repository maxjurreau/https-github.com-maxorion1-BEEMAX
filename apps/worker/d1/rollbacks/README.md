<!-- coderabbit-ai-generated:v1 -->

# Guarded rollback scripts

The scripts cover migrations 0021–0024 only. They are outside the forward migrations directory and never run automatically. Migrations 0001–0020 do not have verified down scripts.

Stop all writers and retain a verified backup before using these scripts. Apply them in descending order, after rolling back the application to code compatible with the target schema. Each script aborts if its relevant tables contain data, including evidence that would otherwise be lost. They remove the matching `d1_migrations` entry only after the schema changes; a later Wrangler migration can reapply it.

These scripts are administrative recovery tools, not a substitute for backup and restore. An interrupted multi-statement rollback can leave a partial schema and requires inspection and recovery. A failed guard can leave the empty `_rollback_guard` helper table; retrying a script reuses it. Never remove operational history to satisfy a guard.
