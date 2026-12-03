<!-- coderabbit-ai-generated:v1 -->

# Identity and registries

An identity carries an ID, type, version, ordered ancestor IDs, status, and creation and update timestamps. `kernel.identities.create(type, version?)` generates an ID using host Web Crypto, defaults the version to `1.0.0`, and sets status to `ACTIVE`. Hosts can inject an ID generator and clock. `create(identity)` validates and copies an existing identity; `fork(parent)` allocates a new ID and appends the parent ID to the inherited lineage. `update(identity)` preserves the ID and creation time and never moves `updatedAt` backward. An identity is a data record; authorization and durable identity history belong to the host.

| Registry | API | Behavior |
| --- | --- | --- |
| `kernel.objects` | `register`, `unregister`, `get`, `list`, `clear`, `size` | Validates identity before insertion and rejects duplicate IDs. Returns object references; keep IDs stable while registered. |
| `kernel.ontology` | `register`, `get`, `list`, `exists` | Rejects duplicate types and copies definitions. Parent references are descriptive and may be registered in any order. |
| `kernel.icvs` | `register`, `get`, `list`, `start`, `stop` | Rejects duplicate IDs. Start and stop delegate to the same runtime exposed as `kernel.runtime`. |
| `AdapterRegistry` | `register`, `replace`, `get`, `list`, `resolve`, `listManifests` | Duplicate IDs throw a collision error and leave the original binding intact. Use `replace` to update an existing binding. |

A missing object, ontology definition, or ICV lookup returns `undefined`. `UniverseObject.serialize()` exports finite, acyclic JSON data; `ObjectFactory.fromJSON` validates and restores the base fields with the supplied subclass. Put portable subclass data in state or metadata. See [ICV coordination](../README.md#icv-coordination) for lifecycle and delivery semantics.