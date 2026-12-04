<!-- coderabbit-ai-generated:v1 -->

# Security & RBAC Runbook

## Current access model

Staff authenticate with configured opaque bearer credentials. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4cd908a4a8fb16020ebb5833d35a1c107c99cbba8b178f492df2545d66be0ab2 -->

Server-verified roles are `Governor`, `Admin`, `Operator`, `Read Only`, `Architect`, `Executive`, `Researcher` and `Guest`. Staff can read workflow and assignment metadata. Governor and Executive can create workflows and read history and result text. Governor supervises execution and manages security; Governor or Architect can administer the research ICV.

<!-- /coderabbit-ai-generated:v1 --> See [staff authentication](../07_MAX_ECOSYSTEM.md#staff-authentication).

## Investigate a denial

1. Confirm the Worker and deployment version, then check whether the request includes the intended staff credential. A `401` indicates authentication failed; a `403` indicates insufficient access.
2. Check the role returned by `GET /api/session` and the endpoint requirements in the [API reference](../PORTAL-OS1-MANUAL.md#10-api-endpoint-reference). Do not inspect or share a user's token in tickets or logs.
3. Review the Governor security center and authorization audit. Failures can also result from missing migrations or an unavailable database; check Worker logs and the deployment record.

JWT login, refresh token reuse detection and token-expiry checks are planned and are not the current staff authentication mechanism. Removing or changing a configured staff credential invalidates it on the next request; plan credential rotation and session handling with the operator.

## Access changes and incident response

Use an approved human process for access requests and Governor review. Update configured credentials only through the authorized secret-management process and document the change in the organization's operations record. The proposed automatic elevation workflow and its approval audit trail are not implemented.

For a security alert: acknowledge, optionally assign a configured staff ID, investigate, contain the issue through the relevant operational process, resolve with notes and archive. Review the audit timeline and preserve incident evidence. Automatic escalation is disabled until policies are explicitly configured; retention and rate-limit monitoring are not implemented. See [Governor operations](GOVERNOR_OPERATIONS.md#security-alert-handling).
