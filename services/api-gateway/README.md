<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:bd00340289b3e5242e1e0c5c00fd45e4f7152e5f6edfadbce3bfbdb46e662007 -->

# BEEMAX API gateway

The gateway is mounted under `/api` by the existing Worker after its staff, role and origin checks. It does not provide authentication when used on its own; hosts must enforce their own access, scope, audit and request boundaries.

The Worker connects `GET /domains` and `GET /domains/:id` to its existing divisions, `GET /runtime/status` and `GET /runtime/health` to stored process and system data, and `GET /architect/topology` to the existing manifold. Domain IDs returned by the API are stored division IDs. Status reflects the underlying response and is not a live ICV health guarantee.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:fd3984d6cd03061d4874b4e0f836c25eb5df400bdfd1995f4305ecbd9430708d -->

Read-only ICV and provenance routes return `503 UNCONFIGURED` in the Worker until their backing services are bound. ICV lifecycle POST routes return 405. Simulation, asset, event and message routes remain unavailable until their backing services are bound. The gateway does not report success, health, or replay integrity without a corresponding operation.

<!-- /coderabbit-ai-generated:v1 -->

## Host-owned kernel adapters

`kernelServices(kernel)` binds ICV lifecycle, asset storage in the object registry, event publication and directed message delivery to a host-owned MAX-CORE `Kernel`. `simulationServices(models, generateId?)` accepts a host-supplied map of registered simulation models and returns simulation and provenance services. Simulation creation accepts `{ modelId }`; advance accepts `{ inputs }`. Replay uses the actual engine records, rejects an empty run and reports the measured outcome. These adapters are process-local: the host must own their lifecycle and provide any durability, isolation and authorization before use across requests. Runs, ticks and objects are bounded to 1000 per adapter instance. Event and message history require separate backing services. Asset creation stores the JSON body as object state under an asset identity.

The Worker does not bind these process-local adapters: edge isolates can be restarted or handle requests independently. Use a durable, authorised host and registered models before enabling stateful production routes. Existing endpoints and their contracts remain available.

<!-- /coderabbit-ai-generated:v1 -->
