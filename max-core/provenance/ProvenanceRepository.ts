import type { ProvenanceEvent } from "./ProvenanceEvent.js";

export interface ProvenanceRepository {
  record(event: ProvenanceEvent): void;
  get(id: string): ProvenanceEvent | undefined;
  list(entityId?: string): ProvenanceEvent[];
}
