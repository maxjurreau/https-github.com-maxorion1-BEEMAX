<!-- coderabbit-ai-generated:v1 -->

# MAX-CORE changelog

## 0.2.0 — release candidate

- Added universe object identities, lineage, validation, serialization, and factory restoration, plus object, ontology, and ICV registries.
- Added per-ICV lifecycle coordination, a shared kernel context, in-process event broadcasts, and directed messages. `KernelRuntimeManager` still controls the whole kernel; its interface is now named `KernelLifecycleManager`. `RuntimeManager` describes the per-ICV API.
- Updated regression checks to verify one provenance record per advance, deterministic replay, and rejection of duplicate adapter registrations without replacing the original binding.
- Added [kernel reference docs](docs/Kernel.md), a [replay workflow](docs/Provenance.md), and a CI workflow for core checks and Worker storage integration.

The v0.3 queue builds on the coordination primitives already in this candidate. It covers production ICV orchestration and an ICV-Sports MVP. No release tag or package publication is implied by this changelog.