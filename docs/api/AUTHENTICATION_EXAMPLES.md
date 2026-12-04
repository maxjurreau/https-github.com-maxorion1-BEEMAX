<!-- coderabbit-ai-generated:v1 -->

# API Authentication Examples

## Current staff authentication

The Portal Worker accepts an opaque bearer credential configured through `GOVERNOR_API_TOKEN` or hashed entries in `STAFF_CREDENTIALS`. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a2a1f39e72c609f8e8e4f49826c8e6bb0a9ebd3e1dff6498db8e1dc2df8d9bfb -->

Supported roles are Governor, Admin, Operator, Read Only, Architect, Executive, Researcher and Guest. Authenticated staff can read workflow and assignment metadata; Governor and Executive can read history and result text. Governor supervises execution and manages security.

<!-- /coderabbit-ai-generated:v1 --> The [staff configuration guide](../07_MAX_ECOSYSTEM.md#staff-authentication) describes named credentials. Public bootstrap tokens cannot authenticate remotely.

Use private values for `PORTAL_URL` and `PORTAL_STAFF_TOKEN` in the examples below. Do not commit credentials or paste them into tickets. A token passed as a command-line argument may be visible to other local processes; use a protected client appropriate to your environment.

### Check your staff session

```sh
curl --fail-with-body -H "Authorization: Bearer $PORTAL_STAFF_TOKEN" "$PORTAL_URL/api/session"
```

A valid staff credential returns an identity with an ID and server-verified role. A missing or invalid credential returns `401`. The frontend stores the staff token in tab memory and clears it on reload or sign-out; signing out of the UI does not revoke the configured server credential.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d7c7c80f4b71df5e54b0dc623fa5d63c7f76c9413f6a8c0b4b44d1804ebfba96 -->

### Read workflows as authenticated staff

<!-- /coderabbit-ai-generated:v1 -->

```sh
curl --fail-with-body -H "Authorization: Bearer $PORTAL_STAFF_TOKEN" "$PORTAL_URL/api/workflows?limit=25"
```

The response contains `items`, `nextCursor` and `hasMore`. See [pagination](PAGINATION.md). The Governor security workspace is the frontend route `/governor/security`; recorded events are available through Governor-protected `/api/security/*` endpoints.

## Planned sessions

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:59805afbf74bb543b9982c9894e18a1b581c779db3ec8328436a610a69f33663 -->

`POST /api/auth/login`, `/api/auth/refresh` and `/api/auth/revoke`, JWT access tokens, refresh rotation and reuse detection are proposed. Their request and response examples are not evidence of a working login flow. Removing or rotating a configured staff credential affects later requests; there is no implemented refresh-token session revocation flow for these staff credentials. See [security and RBAC](../runbooks/SECURITY_RBAC.md).

## Refresh token security: proposed design

This section is design guidance for a future session system, not an operational feature. A short-lived access token would authenticate requests; a longer-lived refresh token would obtain a new pair. Candidate lifetimes are 15 minutes and 30 days respectively, subject to the deployment's security requirements.

On successful refresh, rotate both tokens and invalidate the previous refresh token. Detect reuse of a rotated token, record an audit event, revoke the affected sessions, require reauthentication and alert the Governor through an implemented incident process. The details and handling of concurrent refreshes must be designed and tested before rollout.

Keep refresh tokens out of logs, URLs and query parameters. Choose a storage approach appropriate to the client, such as secure cookies or protected encrypted storage. If compromise is suspected today, rotate or remove the affected configured staff credential through the authorized process, inspect the available audit records and document the incident. Refresh-token reuse events and automatic session revocation are not currently available.


<!-- /coderabbit-ai-generated:v1 -->
