import { describe, expect, it } from "vitest";
import { ProvenanceRecorder, type ProvenanceEvent } from "../index.js";

const event = (id: string, dependencies: string[] = []): ProvenanceEvent => ({
  id, source: "source", type: "counter", timestamp: 1, entityId: "entity", payload: { value: 1 }, dependencies, version: "1",
});

describe("provenance recorder", () => {
  it("records and queries independent snapshots", () => {
    const recorder = new ProvenanceRecorder();
    const first = event("a");
    recorder.record(first);
    first.dependencies.push("changed");
    expect(recorder.get("a")?.dependencies).toEqual([]);
    const found = recorder.list("entity");
    (found[0]!.payload as { value: number }).value = 9;
    expect(recorder.get("a")?.payload).toEqual({ value: 1 });
    expect(recorder.list("other")).toEqual([]);
    expect(() => recorder.record(event("a"))).toThrow("Duplicate");
  });
  it("validates lineage and requires replay to establish an outcome", () => {
    const recorder = new ProvenanceRecorder();
    recorder.record(event("a"));
    recorder.record(event("b", ["a"]));
    expect(recorder.verify<number>("entity", (state, entry) => (state ?? 0) + (entry.payload as { value: number }).value))
      .toEqual({ valid: true, divergence: 0 });
    expect(recorder.verify("missing", () => 0)).toMatchObject({ valid: false });
    expect(recorder.verify("entity", () => { throw new Error("mismatch"); })).toMatchObject({ valid: false, divergence: 1 });
    const broken = new ProvenanceRecorder();
    broken.record(event("a"));
    broken.record(event("b", ["missing"]));
    expect(broken.verify("entity", () => 0)).toMatchObject({ valid: false, reason: expect.stringContaining("dependency") });
    const incomplete = new ProvenanceRecorder();
    incomplete.record(event("a"));
    incomplete.record(event("b"));
    expect(incomplete.verify("entity", () => 0)).toMatchObject({ valid: false, reason: expect.stringContaining("previous") });
  });
});
