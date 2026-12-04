<!-- coderabbit-ai-generated:v1 -->

# Pagination

`GET /api/workflows` returns `{items, nextCursor, hasMore}` ordered by creation time and workflow ID descending. The default limit is 25 and requests above 100 are capped at 100. The response replaced an earlier raw array, so clients must consume `items`.

`GET /api/workflows/history` supports `page` and `pageSize`, or `limit` and an opaque signed `cursor`. It returns items, counts and page metadata as well as `nextCursor` and `hasMore`. Status and module filters bind the cursor to the query. `GET /api/security/audit` also uses signed filter-bound cursors. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:fd361c6a250a9a433db88e3ef298c635c6ef467af5f9472a477aafef9538c5d9 -->

Workflow list, history, security audit, supervised assignment and ICV registry cursors are not interchangeable.

<!-- /coderabbit-ai-generated:v1 --> <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:35ae00fb576feee182be6e74da569a5d4a9860d66f0c8c6e8e8d3b8e0f1c638f -->

The supervised assignment list and ICV registry list also support signed cursors; assignment cursors bind the optional workflow ID filter. The alert list is not cursor-paginated.

<!-- /coderabbit-ai-generated:v1 -->

Set a dedicated Worker secret `WORKFLOW_CURSOR_SIGNING_KEY` of at least 32 bytes. A missing key returns `503` when the server must issue or verify a cursor. Invalid or mismatched cursors return `400`; start again from the first page after changing filters. Page-number workflow history remains available without a signing key.

Ordering is stable for equal timestamps, but traversal is not a snapshot. Records inserted ahead of a cursor appear in a fresh traversal rather than subsequent pages. See the [OpenAPI guide](OPENAPI.md).
