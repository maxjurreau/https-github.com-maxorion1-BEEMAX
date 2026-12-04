<!-- coderabbit-ai-generated:v1 -->

# Portal-OS OpenAPI

`openapi.yaml` is the entry point. Path and schema files are bundled with `npm run openapi:bundle`; `npm run openapi:lint` runs structural validation, Spectral and governance checks. The CI workflow runs both and the contract-driven API tests.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b48fca08cb9b60aacf88439a17803164746e615c833b78632859379447c33293 -->

Operations marked `x-implementation-status: planned` describe future interfaces and are not available. The current staff credential is an opaque bearer token, not a JWT. Governor-only administrative ICV registrations are available under `/registry/icvs`; these records do not establish deployment or grant capabilities. The separate `/icvs` host runtime remains unchanged. Refresh sessions, retention jobs and permission grants for proposed roles remain planned. Topology examples are synthetic and do not indicate live health.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5a84e2bf80c170ab7592c1cf5bad0e87689a0791094dd43f3f8b38ac08b1c1a3 -->

Workflow list, history and security audit use signed cursors with a dedicated Worker secret; workflow history and security audit cursors are filter-bound. Workflow list and history cursors are scoped to their endpoints. The server caps a requested `limit` at 100; history `pageSize` remains bounded to 100. Cursor ordering is deterministic but does not provide a snapshot: records inserted ahead of the cursor after the first page appear on a fresh traversal. The alert list is not cursor-paginated.

The workflow list now returns `{items, nextCursor, hasMore}` instead of an array; existing clients must adopt the page response. A signing key of at least 32 bytes in `WORKFLOW_CURSOR_SIGNING_KEY` is required when a continuation cursor is issued or read. Without it, requests that require a cursor fail with HTTP 503.

<!-- /coderabbit-ai-generated:v1 -->
