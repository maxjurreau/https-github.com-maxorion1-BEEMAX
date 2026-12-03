<!-- coderabbit-ai-generated:v1 -->

# Simulation provenance and replay

`SimulationEngine` advances in logical 1 Hz steps; the host schedules calls. Each successful `advance(inputs)` appends one ordered record. `exportProvenance()` returns the model ID, version, 1000 ms step, and detached records. Each record includes its zero-based sequence and tick, model ID and version, copied inputs, declared dependency IDs, output, confidence, and a provenance reference of the form `modelId@version`.

The reference identifies the model version. The ordered input and dependency records supply replay context. Records currently live in memory; archive exported JSON together with the exact model, initial state, and dependency versions if it must remain reproducible across runs.

## Verification workflow

1. Use a deterministic model with the same initial state and dependency versions.
2. Apply the recorded inputs in order with `advance`; check each tick and output against the exported records.
3. Call `verifyReplay()` on the populated engine. It reruns its own recorded inputs from the initial state and compares each result with the recorded output. A matching replay returns `{ valid: true, divergence: 0 }`; the first mismatch returns `{ valid: false, divergence: 1 }`.
4. Run `npm run test -w max-core -- test/runtime.test.ts -t 'deterministic 1Hz simulation'` to check the reference fixture with two advances and two records.

Record-level `divergence: 0` is written when an advance succeeds; use `verifyReplay()` for measured replay divergence. `executeTick()` and `getReplayProvenance()` expose separate diagnostic history for externally supplied state. That history is outside the `advance` replay stream.