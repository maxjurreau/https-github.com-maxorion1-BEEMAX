<!-- coderabbit-ai-generated:v1 -->

# Runtime slice

The kernel's `modules` registry is independent of the Portal module catalog. It stores manifests in memory, resolves capabilities and transitive dependencies, and rejects missing dependencies and cycles when resolving. ICVs can discover it through their kernel context.

`ICVSports` implements a local game lifecycle. A game is scheduled, may receive score updates, and can be completed once. Each operation emits a typed event through the kernel event bus. The game state changes before event delivery; a subscriber error rejects the operation but does not roll back that change. The ICV has no prediction or external provider integration.

`ProvenanceRecorder` retains independent JSON event snapshots in memory. Verification checks that dependencies refer to earlier events, that each event after the first depends on its entity's preceding event, and that a supplied replay function succeeds. The sports replay function rebuilds each game state and compares it to each recorded output. A successful result applies to the supplied log and replay function; it does not prove that omitted events never existed or provide cryptographic integrity.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e08d72f5c30a2f127a430aa2af7d9682807c8ccb97835b73008c04be5ff43d85 -->

## Sports command

Submit “Create football game” in MAX-COMMAND, enter the league and teams, and confirm creation. Speech drafts the command for review. The Governor-only gateway creates the game in a request-scoped kernel, registers a universe object, emits the event, records provenance and verifies replay. The initial state is SCHEDULED; a score update moves it to ACTIVE in the Worker contract. No match or history is retained after the request. Lifecycle controls and the existing read-only catalog keep their separate behavior.

Core module manifests now require structured capabilities and dependencies, a description, and declared category and status values. The old plural capability lookup continues to work. Dependency versions are exact matches. Legacy snapshots containing string-shaped module manifests must migrate those manifests before restore; snapshots without modules and existing core sports event payloads remain compatible.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e077b6eed78a48940efa585a97d3757dcef66d4382a608b3ca157a4351d25929 -->

## Sports feedback summary

`summarizeSportsFeedback(recorder, gameIds)` replays each selected completed ICV-Sports game and feeds its recorded final score into a deterministic simulation summary. The summary counts wins, draws and points and retains each game's event IDs. Each simulation tick records the event IDs it used; simulation replay checks that the resulting summary can be reproduced. The simulation's confidence field is `0` because this calculation does not establish empirical confidence.

The caller supplies the in-memory recorder and the ordered game IDs. Missing, duplicate, unfinished or inconsistent game histories are rejected. Replay checks consistency of the supplied events; it cannot prove that the scores are real, that the log is complete, or that its source is authorized. This is a local kernel primitive, not a durable feedback pipeline: it does not collect real-world data, update BEEMAX memory, generate curricula, train a model, or send data to MAX-PRIVATE. Those steps require a durable host, verified sources and appropriate ownership and permissions.

## Recovery

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

`captureRuntimeSnapshot` captures registered object data and relationships, ontology definitions, module manifests, ICV descriptors, runtime statuses and optional ICV state. A stateful ICV must implement both `snapshotState` and `restoreState`. ICVs without these methods restore their registration only. Sports snapshots include games. Snapshots are rejected during ICV transitions or in-flight sports operations.

`restoreRuntimeSnapshot` requires trusted factories for registered ICVs and object types, builds a fresh kernel, and restores every ICV as STOPPED without invoking initialization. An operator may subsequently start them. The snapshot is a value supplied to its host; it does not provide storage, automatic recovery, ICV external side-effect recovery, registered kernel services, scheduler jobs, or event and message subscriptions. The host must store snapshots securely and manage those other resources separately.
