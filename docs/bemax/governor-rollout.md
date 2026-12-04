<!-- coderabbit-ai-generated:v1 -->

# Governor rollout

The Governor home is `/beemax`; other staff retain their existing home. The earlier `/bemax` and `/portal/bemax` routes remain available. The home links to modules, the Universe workspace, and the Governor-only Architect view. Client policies control presentation; the Worker remains the authority for API access.

## Modules

`GET /api/modules` returns the declared catalog and `GET /api/modules/:id` returns one entry or 404. The catalog describes planned connections, not live services. MAX-SIM links to the existing recorded scenario viewer. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:875548a2b9e7a8db9685c527badebce749e36faa4b89a3b596f98b4353435915 -->

The MAX-GAMES map describes the requested domain-to-module dependencies; module owners and module-to-module dependencies remain unassigned until explicitly declared.

<!-- /coderabbit-ai-generated:v1 --> The frontend registry can resolve declared dependencies and rejects duplicate IDs, missing dependencies, and cycles.

## Knowledge

`GET /api/knowledge/search?q=...` uses existing owner-scoped memory retrieval. `GET /api/knowledge/sources` returns up to 100 evidence source IDs, labels, and timestamps for the signed-in owner, with `hasMore`. Both use the existing staff boundary. `POST /api/knowledge/index` and `POST /api/knowledge/verify` return 503 until an indexing provider and verification contract are configured.

## Runtime and workspaces

`GET /api/icvs/:id/status` exposes the host adapter's current runtime status when an ICV service is bound; the Worker returns 503 until then. Existing states are CREATED, RUNNING, STOPPED, and FAILED. The proposed additional states do not yet have defined transitions.

The Architect view shows the configured runtime and topology sources and reports unconfigured services as unavailable. Universe-MAX links to existing ecosystem, relationship, worker, simulation, and approval views; the integrated Universe, render, view, and simulation APIs remain unconfigured.

The Worker does not bind the process-local MAX-CORE adapters: no production ICV implementation or simulation model is registered, and recovery semantics for a durable host are not yet specified. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5400de72e76913886108438a3025d92d07006427b53f9e7bc4adc1e27fc54029 -->

ICV lifecycle POST routes return 405. Event, message, asset and simulation operations continue to return 503 until a durable, authorized host is implemented.

<!-- /coderabbit-ai-generated:v1 -->
