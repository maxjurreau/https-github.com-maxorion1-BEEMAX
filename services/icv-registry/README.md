<!-- coderabbit-ai-generated:v1 -->

# ICV administrative foundation

The D1 tables define administrative registrations, lifecycle history and assignments. Their `active` state is administrative; it is not evidence that an ICV is running, healthy, certified or able to execute. Database guards enforce the declared lifecycle and assignment transitions. Starting an assignment requires a running workflow and an active registration.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:104f09456a5a6a8cd2a752ed4ccc1712695772b30760adb99a92830a1e89b242 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f373d93de31e08172755ab7e7587db03ff7cbb7e4c098dadc4c085ecc3f723a8 -->

The existing `/api/icvs` routes expose a separate host runtime contract and are unchanged. `/api/registry/icvs` supports limited registration and lifecycle actions for `research-icv`, initially inactive. Static declarations are not imported automatically. The supervised research path resolves the active D1 registration, executes one supplied source through Workers AI on Governor request and stores a result for review; it is not an autonomous worker.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
