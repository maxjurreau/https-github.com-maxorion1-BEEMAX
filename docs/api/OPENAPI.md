<!-- coderabbit-ai-generated:v1 -->

# OpenAPI Guide

The source entry point is [`openapi/openapi.yaml`](../../openapi/openapi.yaml); path and schema fragments live beside it. Operations marked `x-implementation-status: planned` are proposals, not implemented endpoints. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:43eb33d6a176c331d1a50a6ff5f615fae31f0d2c2f853ca90eeff2412b9dd32c -->

The existing `/api/icvs` host API is distinct from the limited `/api/registry/icvs` administrative registry.

<!-- /coderabbit-ai-generated:v1 -->

```sh
npm run openapi:lint
npm run openapi:test-rules
npm run openapi:bundle
```

The bundle is written to `dist/openapi/portal-os.yaml`. The lint script runs Redocly validation, Spectral and governance checks. Contract tests cover implemented Governor operations and their documented response shapes; they do not establish that planned APIs or a deployed Worker work. See the [OpenAPI README](../../openapi/README.md), [endpoint reference](../PORTAL-OS1-MANUAL.md#10-api-endpoint-reference), [errors](ERROR_CODES.md) and [pagination](PAGINATION.md).
