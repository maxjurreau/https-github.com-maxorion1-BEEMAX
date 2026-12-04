<!-- coderabbit-ai-generated:v1 -->

# Mission Control Runbook

Open `/governor` or `/mission-control` and sign in with a Governor staff credential. Both routes lead to `/portal/mission-control`. The security workspace is `/governor/security`. See the [Governor runbook](GOVERNOR_OPERATIONS.md) for operational actions.

## Workflow monitoring

The command bar previews a supported sports scouting route and can create a draft. It does not execute an ICV. The tracked panel shows paginated workflow states; the history panel includes terminal states and recorded failed attempts. Open an item for its transition history. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:961f9ca4fb490c19664e27188f5a92c587f69524fd9bffa39081ef68d7b7b0af -->

A failed workflow may be requeued with a reason; the record is queued, not executed. Supervised assignment status and generated or reviewed result text appear in workflow detail.

<!-- /coderabbit-ai-generated:v1 -->

## ICVs and topology

The ICV panel shows declarations rather than live runtime state. The topology panel shows registry relationships; its health is unknown. The recorded topology link points to a separate view. Investigate live service health using actual monitoring rather than interpreting declared nodes as health checks.

## Security and governance

The security center reports recorded staff authentication and authorization failures, alerts, a recent timeline, filters and Governor-only CSV or JSON export. It also displays escalation records, but automatic escalation is inactive until policies are configured. Token reuse and auth rate limiting are not monitored in the current implementation. Use the alert lifecycle in [Governor operations](GOVERNOR_OPERATIONS.md#security-alert-handling).

Review governance and activity panels for available records. Approval surfaces and actions depend on their underlying APIs and permissions; the existence of a panel does not establish that every proposed governance workflow is connected.

## When data is missing

Check sign-in and Governor permission, the deployed revision, D1 migration status and Worker logs. See [troubleshooting](TROUBLESHOOTING.md). The workflow list and audit cursors require a configured signing key when a continuation cursor is issued or read; page-based history is available separately.
