<!-- coderabbit-ai-generated:v1 -->

# API Contract Test Examples

Contract tests compare actual responses and access controls with the [OpenAPI specification](../../openapi/openapi.yaml). Operations marked planned do not establish a working API.

## Existing tests

`tests/rbac/openapi-contract.spec.ts` reads the bundled specification and checks implemented Governor operations with synthetic staff identities. It verifies anonymous and unauthorized requests as well as declared response schemas. `tests/e2e/workflow-list.spec.ts` checks the workflow list and detail endpoints, cursor continuity and authentication. `tests/e2e/pagination.spec.ts` exercises history ordering and inserts between pages. Test D1 data and provider responses are synthetic.

```sh
npx vitest run tests/rbac/openapi-contract.spec.ts tests/e2e/workflow-list.spec.ts tests/e2e/pagination.spec.ts
npm run openapi:lint
npm run openapi:test-rules
```

## Examples of current assertions

For a successful workflow page, check that `items` is an array and `hasMore` is boolean. Verify that a continuation cursor is present only when another page is available, and traverse pages with timestamp ties without duplicates. A malformed cursor returns `400` on the workflow list and history APIs; the common `SEC_003` code is not universally implemented.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5279f506fbc8e131500a7bcd434bca93f068e97816de1df99727c2c6e2282ab9 -->

For a protected workflow or security operation, missing staff authentication returns `401` with `AUTH_001`; insufficient permission returns `403`.

<!-- /coderabbit-ai-generated:v1 --> Authorization code values vary by route. Creating the currently supported scouting workflow returns `201` and begins in `draft`; queueing is a separate transition.

## Future contract coverage

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b5f8ed57cbfeab8c971e867facf10e7e7d48b63dd9bb018d37e55956df64cf19 -->

Login and refresh sessions and broader ICV and assignment APIs are planned. The supervised research tests exercise the limited registry, execution and result flow with mocked Workers AI. Add further request, response, authorization and lifecycle tests as APIs grow.

<!-- /coderabbit-ai-generated:v1 --> A sample assertion is not proof that a planned route works. Check current role requirements and schema response codes against the operation under test rather than assuming all endpoints share identical errors.
