# MAX-CORE

Platform-neutral foundation for MAX products. This directory is an independent npm workspace named `max-core`, staged in the existing repository; it can be extracted into a standalone repository. It has **zero production dependencies** and no imports from product code.

```sh
npm run build -w max-core
npm run typecheck -w max-core
npm run test -w max-core
npm run sample -w max-core
```

```ts
import { State, Event, Kernel } from "max-core";
const state = new State({ count: 0 });
const events = new Event<{ changed: number }>();
events.subscribe("changed", (count) => state.patch({ count }));
events.emit("changed", 1);
const kernel = new Kernel();
kernel.services.register("counter", { start() {}, stop() {} });
await kernel.boot();
await kernel.shutdown();
```

## Developer guide

- [Architecture and contracts](docs/Architecture.md)
- [Storage, sync, conflict resolution, and recovery](docs/Storage.md)
- [Web, iOS, Android, and desktop adapters](docs/Adapters.md)
- [Runtime lifecycle, scheduling, and detection](docs/Runtime.md)
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:088af8984d38015241e0c03adfe56d58789b869b061ea4ababe4c5e2300b724e -->

- [Deterministic simulations](docs/Simulation.md)
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ccc028e0806408477f31aa8db0a6bee915330acc4f6ef7dd2babd3509576a640 -->

- [Module discovery, sports events, provenance and recovery](docs/RuntimeSlice.md)
- [PostgreSQL feedback schema and transaction](docs/PostgresFeedback.md)

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

Native host SDKs, authenticated sync routing, and deployment are supplied by the integrating application. No product orchestration, purchase provider, or notification service is bundled. Existing Portal clients continue to use their Worker API.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a2a97dbba7a5735c6c5a38ba46a22e273e211c7fab7a168b2b8d86ecc5ccef7b -->

## Minimal substrate

```ts
import { Kernel, ObjectFactory, SportsObject } from "max-core";

const kernel = new Kernel();
kernel.ontology.register({ type: "sports" });

const team = new SportsObject(kernel.identities.create("sports"));
team.team = "MAX";
kernel.objects.register(team);

const restored = ObjectFactory.fromJSON(SportsObject, JSON.parse(team.serialize()));
```

`IdentityEngine.create(type)` generates a UUID with the host's Web Crypto API and defaults to version `1.0.0` and status `ACTIVE`. Hosts may inject an ID generator and clock. `create(identity)` validates and copies an existing identity. `fork` appends the parent's ID to a new identity's lineage; `update` preserves the ID and keeps the timestamp from moving backward.

The object registry validates identities before insertion and keeps references by ID. Keep IDs stable while registered. The ontology registry returns copies of its definitions; parent references are descriptive and may be registered in any order. Both registries reject duplicates. Object serialization accepts finite, acyclic JSON data and restores the base fields that the factory validates. Custom subclass fields should live in state or metadata if they need to survive a round trip.

These primitives keep their data in memory. Use the existing authorized persistence and governance boundaries for durable identity, history, and verification evidence.

## ICV coordination

Register an ICV with `kernel.icvs.register(icv)`. Call `kernel.runtime.start(id)` to initialize it with a shared `KernelContext` containing the object and ontology registries, the event bus, the message router, and the ICV runtime. The existing registry `start` and `stop` methods use the same runtime. ICVs with a parameterless `initialize` still work; hosts call `execute` and choose when to start or stop individual ICVs.

`status(id)` and `list()` return snapshots of the last lifecycle outcome. Restart stops an active or failed ICV before initializing it again. Transitions on the same ICV cannot overlap. If initialization or shutdown fails, the runtime reports `FAILED` and forwards the error. Shutdown hooks should be able to clean up partial initialization and tolerate retries. The runtime does not poll ICV health.

`context.events.publish(event)` broadcasts to subscribers of that event type and waits for all matching handlers. Handler failures are reported together as an `AggregateError`. `context.messages.send(message)` awaits the handler registered for `message.to` and rejects if no route exists. Subscribe and register during initialization, then call the returned cleanup functions from shutdown so a restart can register fresh handlers. Both channels deliver in process; neither queues or persists traffic.

`KernelRuntimeManager` continues to control the whole kernel. Its interface is now named `KernelLifecycleManager`; `RuntimeManager` is the interface for individual ICVs. The existing synchronous `Event` API remains available for local notifications.


<!-- /coderabbit-ai-generated:v1 -->
