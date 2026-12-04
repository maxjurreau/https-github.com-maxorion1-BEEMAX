<!-- coderabbit-ai-generated:v1 -->

# API Errors

The [error catalogue](../../contracts/error-catalog.json) is proposed; do not assume every route returns its codes or the common `code`, `message`, `correlationId` shape. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d025d2e06f8d695632865570802219316853149fe54ee08e6285233bfa17b713 -->

Workflow, security, supervised assignment and registry failures include a code, message and correlation ID alongside the existing `error` field. Other APIs may still return only `{ "error": "..." }`.

<!-- /coderabbit-ai-generated:v1 -->

| HTTP status | Typical meaning |
| --- | --- |
| 400 | Invalid request, query or cursor |
| 401 | Staff credential not accepted |
| 403 | Authenticated identity lacks access |
| 404 | Resource not found |
| 409 | Action not permitted in the current state or a conflicting update |
| 503 | Required service, database or cursor signing configuration unavailable |

For authorization responses on workflow and security routes, `AUTH_001` denotes missing or invalid staff authentication; `AUTHZ_002` denotes the Governor requirement; workflow requeue denials use `AUTHZ_003`. Exact behavior depends on the route and deployed revision. See [troubleshooting](../runbooks/TROUBLESHOOTING.md).
