<!-- coderabbit-ai-generated:v1 -->

# Portal-OS OpenAPI

`openapi.yaml` is the entry point. Path and schema files are bundled with `npm run openapi:bundle`; `npm run openapi:lint` runs structural validation, Spectral and governance checks. The CI workflow runs both and the contract-driven API tests.

Operations marked `x-implementation-status: planned` describe future interfaces and are not available. The current staff credential is an opaque bearer token, not a JWT. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e27497cc76b0c2dcf3c33f99b2e97f707e35060814f7d9fe372537e0dba20bb7 -->

The limited research ICV registry and supervised assignment APIs are implemented; refresh sessions, retention jobs and broader ICV operations remain planned.

<!-- /coderabbit-ai-generated:v1 --> Topology examples are synthetic and do not indicate live health.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5a84e2bf80c170ab7592c1cf5bad0e87689a0791094dd43f3f8b38ac08b1c1a3 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:164d96053e36db15e3fb0ab736d707781285034afff8100ef83aea54230e48e0 -->

Workflow list, history, security audit, ICV registry and supervised assignment list use signed cursors with a dedicated Worker secret. History, audit and assignment filters bind the cursor to the query. Cursors are scoped to their endpoints.

<!-- /coderabbit-ai-generated:v1 --> The server caps a requested `limit` at 100; history `pageSize` remains bounded to 100. Cursor ordering is deterministic but does not provide a snapshot: records inserted ahead of the cursor after the first page appear on a fresh traversal. The alert list is not cursor-paginated.

The workflow list now returns `{items, nextCursor, hasMore}` instead of an array; existing clients must adopt the page response. A signing key of at least 32 bytes in `WORKFLOW_CURSOR_SIGNING_KEY` is required when a continuation cursor is issued or read. Without it, requests that require a cursor fail with HTTP 503.

<!-- /coderabbit-ai-generated:v1 -->
