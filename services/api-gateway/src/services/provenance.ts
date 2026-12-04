import type { ProvenanceRecorder } from "../../../../max-core/provenance/ProvenanceRecorder.js";

/** The host is responsible for ownership, authorization and durability. */
export function provenanceEventServices(recorder: ProvenanceRecorder) {
  return {
    provenanceEvents: {
      async list() { return recorder.list(); },
      async get(id: string) { return recorder.get(id) ?? null; },
    },
  };
}
