<!-- coderabbit-ai-generated:v1 -->

# ICV administrative foundation

The D1 tables define administrative registrations, lifecycle history and assignments. Their `active` state is administrative; it is not evidence that an ICV is running, healthy, certified or able to execute. Database guards enforce the declared lifecycle and assignment transitions. Starting an assignment requires a running workflow and an active registration.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:104f09456a5a6a8cd2a752ed4ccc1712695772b30760adb99a92830a1e89b242 -->

The existing `/api/icvs` routes expose a separate host runtime contract and are unchanged. The proposed registry API, request schemas and examples are marked planned in `openapi/openapi.yaml`; those endpoints are not implemented. The static ICV declarations have not been imported into D1, and the database is not yet the authoritative source for the existing runtime or Portal registries. Initial registration status and API route compatibility require a decision before implementation. No autonomous executor is connected.

<!-- /coderabbit-ai-generated:v1 -->
