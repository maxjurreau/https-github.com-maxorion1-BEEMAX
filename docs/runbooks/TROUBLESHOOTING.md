<!-- coderabbit-ai-generated:v1 -->

# Troubleshooting Runbook

Use this runbook with the [installation guide](../INSTALLATION.md) and [workflow contract](../../contracts/workflows.api.json). Confirm the deployed build commit, target Worker and D1 database before investigating production. Do not paste tokens into logs or support messages.

## A workflow remains queued

1. Open Mission Control and inspect the workflow detail and recorded transitions, or use `GET /api/workflows/:id` and `GET /api/workflows/history/:id` with a Governor credential.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:489a32d32933ac50831b634a89ca08730eacc77b63440612288fa24a5a3ad066 -->

2. A queued workflow does not automatically advance. For supervised research, confirm that an active research ICV has been resolved and assigned, then a Governor must explicitly start execution.

<!-- /coderabbit-ai-generated:v1 -->
3. Investigate recorded failures before requeueing. Only failed workflows can be requeued, and a reason is required. Requeueing does not run the work.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b2138519408e1634fe5e6359f0bff62958dbaea296856b93256e4fe535d4b1c6 -->

The supervised research APIs support one registered ICV and one assignment. Do not treat a static declaration or administrative active status as proof of a healthy executor.

<!-- /coderabbit-ai-generated:v1 -->

## A workflow is running but has not progressed

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:038dcd9e1913e3c74c90b8f5f468d1c91b92b633126c9723d1d226a34adfc0df -->

Review history, assignment and generated result. A Worker interruption during an upstream call can leave a running assignment without a result; inspect the Worker and provider accounting before recovery. Do not assume it is safe to repeat an uncertain external request or claim a result exists.

<!-- /coderabbit-ai-generated:v1 -->

## Invalid cursor or unavailable page

`400` can indicate a malformed cursor, changed filters or a cursor used on a different endpoint. Restart at the first page with the intended filters. `503` with `Cursor signing is not configured` means the Worker lacks a valid `WORKFLOW_CURSOR_SIGNING_KEY` of at least 32 bytes. Keep the key stable across deployed instances; changing it invalidates existing cursors. Page-number workflow history can be used without cursor signing.

## Sign-in or permission failure

A `401` indicates the staff credential was not accepted; verify the correct Worker, bearer credential and server-side `GOVERNOR_API_TOKEN` or `STAFF_CREDENTIALS` configuration. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:66872ec1f180a828c10b8eea96a64adbd4279a6b16e74a34e9aac52d7f5f6a55 -->

A `403` indicates that the authenticated role lacks access. Workflow and assignment metadata are readable by authenticated staff; history and result text require Governor or Executive, and execution and security operations require Governor.

<!-- /coderabbit-ai-generated:v1 --> Public bootstrap credentials cannot authenticate remotely. Current staff access does not use JWT expiry or refresh tokens. Review Governor security audit events where available.

## OpenAPI, tests or typecheck fail

Run `npm run openapi:lint` to validate and bundle the specification, and `npm run openapi:test-rules` for governance rule checks. Check references, operation IDs and whether an endpoint is marked planned. Run `npm test` for the repository tests and `npm run typecheck` for workspace typechecks. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c5e88e4dfbf7bc749fdb40877212bc1bad61ca0dac0792fcc9fd68a9198b7b0d -->

Inspect the current output and fix failures before release; a prior local Worker typecheck passed after the compatibility repairs.

<!-- /coderabbit-ai-generated:v1 -->

## Deployment or migrations

Check the Cloudflare build summary for the branch and commit, then read the full migration and deploy logs. `No migrations to apply` applies to the migration files in that build and the selected database; it does not establish that a newer commit was deployed. `npm run deploy:worker:with-migrations` changes remote D1 before deploying. Follow the [deployment checklist](GOVERNOR_OPERATIONS.md#deployment-checklist) and the [guarded rollback instructions](../../apps/worker/d1/rollbacks/README.md) when recovery is needed.
