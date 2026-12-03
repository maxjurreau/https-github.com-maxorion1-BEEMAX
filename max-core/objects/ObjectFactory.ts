import { IdentityEngine } from "../identity/IdentityEngine.js";
import type { Identity } from "../identity/Identity.js";
import type { Relationship } from "../ontology/Relationship.js";
import { copyJson } from "../state/value.js";
import { IdentityValidator } from "../validation/IdentityValidator.js";
import type { VerificationResult } from "../verification/VerificationResult.js";
import type { UniverseObject } from "./UniverseObject.js";

const validator: IdentityValidator = new IdentityValidator();
const identities = new IdentityEngine();

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

function requiredString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function relationship(value: unknown): value is Relationship {
  return record(value) && requiredString(value.targetId) &&
    requiredString(value.relationType) &&
    (value.metadata === undefined || record(value.metadata));
}

function verification(value: unknown): value is VerificationResult {
  return record(value) &&
    (value.status === "PASS" || value.status === "WARNING" || value.status === "FAIL") &&
    typeof value.confidence === "number" && value.confidence >= 0 && value.confidence <= 1 &&
    typeof value.timestamp === "number" && Number.isFinite(value.timestamp) &&
    (value.reason === undefined || typeof value.reason === "string");
}

export class ObjectFactory {
  static fromJSON<T extends UniverseObject>(
    cls: new (identity: Identity) => T,
    data: unknown,
  ): T {
    if (!record(data)) throw new TypeError("Invalid universe object");
    const { identity, state, metadata, relationships, verification: result } = data;
    validator.assert(identity);
    if (!record(state) || !record(metadata))
      throw new TypeError("Invalid universe object state or metadata");

    const links: unknown[] = Array.isArray(relationships) ? Array.from(relationships) : [undefined];
    if (!links.every(relationship)) throw new TypeError("Invalid universe object relationships");
    if (result !== undefined && !verification(result))
      throw new TypeError("Invalid universe object verification");

    const stateCopy = copyJson(state);
    const metadataCopy = copyJson(metadata);
    const linksCopy = copyJson(links);
    const resultCopy = result === undefined ? undefined : copyJson(result);
    const instance = new cls(identities.create(identity));
    instance.state = stateCopy;
    instance.metadata = metadataCopy;
    instance.relationships = linksCopy;
    if (resultCopy !== undefined) instance.verification = resultCopy;
    else delete instance.verification;
    return instance;
  }
}
