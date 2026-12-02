import type { ProvenanceEvent } from "./ProvenanceEvent.js";

/** Replay must independently reconstruct state and reject a mismatched recorded output. */
export type ProvenanceReplay<T> = (state: T | undefined, event: ProvenanceEvent) => T;
export interface ProvenanceVerification {
  valid: boolean;
  divergence: number;
  reason?: string;
}
