<!-- coderabbit-ai-generated:v1 -->

# Deployment and Rollback Runbook

## When to consider rollback

Investigate authentication failure, data integrity issues, a security incident or a critical API outage. Record the affected version and pause further deployments while assessing the safest recovery. If urgent, restore service with a known-good application version compatible with the current database; record the action and verify recovery.

## Application rollback

Select a previously verified Worker version in the deployment system and restore or redeploy it using the authorized release process. Check the target account, Worker and D1 binding. Application rollback does not undo migrations. An older release must be compatible with the current D1 schema and data.

Afterward verify staff sign-in, authorization, workflow creation and history, Mission Control, the security center, alert handling and audit logging where supported. Treat each check as pending until it has actually passed. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:394e3a387773e90fe8f3ed342be897c52ea5e327f06036e15291d7546b38cc86 -->

The limited research ICV and supervised assignment APIs must be verified separately against the selected deployment.

<!-- /coderabbit-ai-generated:v1 -->

## Database recovery

Review deployed migrations and confirm a usable backup before changing the database. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:52a12e0a28302dc24ceada28245ab13c3bef93e0fd3ed5f460af6bd998ab23ff -->

The manual guarded down scripts cover **0021–0025 only**

<!-- /coderabbit-ai-generated:v1 -->, and refuse to remove relevant data. Stop writers, assess dependencies, use descending order and follow the [rollback guide](../../apps/worker/d1/rollbacks/README.md). Migrations 0001–0020 lack verified down scripts. An interrupted rollback can leave a partial schema. Use backup and restore procedures for data recovery; never delete history to bypass a guard.

`npx wrangler d1 migrations list DB --local` lists unapplied local migrations. Select the remote database explicitly only when authorized and after verifying the target. `npm run deploy:worker:with-migrations` applies pending remote migrations before deployment.

## API contract and verification

Restore the specification from the selected release together with compatible implementation changes; run `npm run openapi:lint` to validate and bundle it. Check HTTP responses, permissions and pagination against that release. Record what passed or failed for authentication, authorization, workflows, history, Mission Control, security alerts and audit logging.

## Incident record

Capture the version, timeline, symptoms, cause when known, recovery actions and verification results in the organization's operations record. Do not include credentials or unnecessary personal data.
