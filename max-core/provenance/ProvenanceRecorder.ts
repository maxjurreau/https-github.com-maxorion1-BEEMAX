import type { ProvenanceRepository } from "./ProvenanceRepository.js";
import { copyJson } from "../state/value.js";
import type { ProvenanceEvent } from "./ProvenanceEvent.js";
import type { ProvenanceReplay, ProvenanceVerification } from "./ProvenanceTypes.js";

/** In-memory append-only event log. Verification does not assert cryptographic integrity. */
export class ProvenanceRecorder implements ProvenanceRepository {
  private readonly events: ProvenanceEvent[] = [];
  private readonly positions = new Map<string, number>();

  record(event: ProvenanceEvent): void {
    if (!event || [event.id, event.source, event.type, event.entityId, event.version]
      .some((value) => typeof value !== "string" || !value.trim()) ||
      !Number.isFinite(event.timestamp) || event.timestamp < 0 || !Array.isArray(event.dependencies) ||
      event.dependencies.some((id) => typeof id !== "string" || !id.trim()) ||
      new Set(event.dependencies).size !== event.dependencies.length)
      throw new TypeError("Invalid provenance event");
    if (this.positions.has(event.id)) throw new Error(`Duplicate provenance event: ${event.id}`);
    const snapshot = copyJson(event);
    this.positions.set(snapshot.id, this.events.length);
    this.events.push(snapshot);
  }
  get(id: string): ProvenanceEvent | undefined {
    const index = this.positions.get(id);
    return index === undefined ? undefined : copyJson(this.events[index]!);
  }
  list(entityId?: string): ProvenanceEvent[] {
    return this.events.filter((event) => entityId === undefined || event.entityId === entityId).map((event) => copyJson(event));
  }
  verify<T>(entityId: string, replay: ProvenanceReplay<T>): ProvenanceVerification {
    const relevant = this.events.filter((event) => event.entityId === entityId);
    if (!relevant.length) return { valid: false, divergence: 1, reason: "No provenance events" };
    let previous: string | undefined;
    let state: T | undefined;
    try {
      if (typeof replay !== "function") throw new Error("Replay function required");
      for (const event of relevant) {
        const position = this.positions.get(event.id)!;
        if (event.dependencies.some((id) => {
          const dependency = this.positions.get(id);
          return dependency === undefined || dependency >= position;
        })) throw new Error(`Invalid dependency in ${event.id}`);
        if (previous !== undefined && !event.dependencies.includes(previous))
          throw new Error(`Missing previous event dependency in ${event.id}`);
        state = replay(state, copyJson(event));
        previous = event.id;
      }
      return { valid: true, divergence: 0 };
    } catch (error) {
      return { valid: false, divergence: 1, reason: error instanceof Error ? error.message : "Replay failed" };
    }
  }
}
