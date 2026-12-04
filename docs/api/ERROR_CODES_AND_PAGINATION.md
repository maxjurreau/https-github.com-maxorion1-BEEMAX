<!-- coderabbit-ai-generated:v1 -->

# Error Codes & Pagination Guide

## Error responses

The proposed common error shape has `code`, `message` and `correlationId`. It is not universal. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8578e8fa6f42fe386f14c54a25f92dd3b8cc48d3fcdc6cb94cebb6a0e67b9d5d -->

Workflow, security, supervised assignment and registry failures include those fields alongside `error`; unrelated APIs may still return only `{ "error": "..." }`.

<!-- /coderabbit-ai-generated:v1 --> Consult the [error guide](ERROR_CODES.md) and [proposed catalogue](../../contracts/error-catalog.json) before relying on a code. Retry and rate-limit fields are proposals, not a universal response contract.

Typical responses are `400` for an invalid query or cursor, `401` for missing or invalid staff authentication, `403` for insufficient permission, `404` for a missing resource, `409` for an invalid action or conflicting update, and `503` for an unavailable dependency or cursor signing configuration.

## Cursor pagination

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:972a595003d618e9b6548a6b27db3e29b61dba23c20fca0e702748b2981d9e69 -->

The workflow list, workflow history, security audit, supervised assignment list and ICV registry list support signed cursors. The security alert list is not cursor-paginated.

<!-- /coderabbit-ai-generated:v1 --> Workflow history also supports page numbers.

```text
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:dffaa9363b649486f8dfd2f58ea7317cac6d96207c0ca2a2708b636a8b0fee60 -->

GET /api/workflows?limit=1
```

Example response when another page exists:

```json
{
  "items": [{
    "workflowId": "wf-123", "name": "Research", "module": "max-sport",
    "status": "queued", "progress": 0, "assignedIcvs": [], "steps": [],
    "createdAt": "2026-12-01T10:00:00Z", "correlationId": "corr-123"
  }],
  "nextCursor": "opaque-example-cursor", "hasMore": true
}

<!-- /coderabbit-ai-generated:v1 -->
```

The example cursor is illustrative, not a valid signed token. Send the exact returned `nextCursor` as the next request's `cursor` parameter. The default limit is 25 and the effective maximum is 100. The Worker requires a dedicated `WORKFLOW_CURSOR_SIGNING_KEY` of at least 32 bytes when issuing or verifying a cursor. Cursor values are opaque, endpoint-specific and, where filters apply, bound to those filters.

Workflow ordering uses creation time and workflow ID descending to break ties; audit ordering uses event creation time and event ID descending. A traversal is not a snapshot: newer inserts ahead of the cursor require a fresh traversal. See [pagination](PAGINATION.md) for operational details.
