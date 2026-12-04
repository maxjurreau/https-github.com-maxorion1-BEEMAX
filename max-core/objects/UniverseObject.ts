import type { Identity } from "../identity/Identity.js";
import type { Relationship } from "../ontology/Relationship.js";
import type { VerificationResult } from "../verification/VerificationResult.js";

import { copyJson } from "../state/value.js";
import type { Serializable } from "./Serializable.js";

export interface UniverseObjectData {
  identity: Identity;
  state: Record<string, unknown>;
  metadata: Record<string, unknown>;
  relationships: Relationship[];
  verification?: VerificationResult;
}

export abstract class UniverseObject implements Serializable<UniverseObjectData> {
  readonly identity: Identity;
  state: Record<string, unknown> = {};
  metadata: Record<string, unknown> = {};
  relationships: Relationship[] = [];
  verification?: VerificationResult;

  protected constructor(identity: Identity) {
    this.identity = identity;
  }

  addRelationship(relationship: Relationship): void {
    this.relationships.push(relationship);
  }

  updateState(key: string, value: unknown): void {
    Object.defineProperty(this.state, key, { value, writable: true, configurable: true, enumerable: true });
  }

  verify(result: VerificationResult): void {
    this.verification = result;
  }

  toJSON(): UniverseObjectData {
    const { identity, state, metadata, relationships, verification } = this;
    return copyJson({
      identity, state, metadata, relationships,
      ...(verification === undefined ? {} : { verification }),
    });
  }

  serialize(): string {
    return JSON.stringify(this.toJSON(), null, 2);
  }
}
