import { IdentityValidator } from "../validation/IdentityValidator.js";
import type { Identity } from "./Identity.js";

function randomUUID(): string {
  const { crypto } = globalThis as { crypto?: { randomUUID?: () => string } };
  if (!crypto?.randomUUID) throw new Error("Host UUID generator required");
  return crypto.randomUUID();
}

const validator: IdentityValidator = new IdentityValidator();

export class IdentityEngine {
  constructor(
    private readonly generateId: () => string = randomUUID,
    private readonly now: () => number = Date.now,
  ) {}

  create(identity: Identity): Identity;
  create(type: string, version?: string): Identity;
  create(input: Identity | string, version = "1.0.0"): Identity {
    if (typeof input !== "string") {
      validator.assert(input);
      const { id, type, version, lineage, status, createdAt, updatedAt } = input;
      return { id, type, version, lineage: [...lineage], status, createdAt, updatedAt };
    }

    const now = this.now();
    const identity = {
      id: this.generateId(), type: input, version, lineage: [],
      status: "ACTIVE", createdAt: now, updatedAt: now,
    };
    validator.assert(identity);
    return identity;
  }

  fork(parent: Identity): Identity {
    const source = this.create(parent);
    const child = this.create(source.type, source.version);
    return { ...child, lineage: [...source.lineage, source.id] };
  }

  update(identity: Identity): Identity {
    const current = this.create(identity);
    return this.create({ ...current, updatedAt: Math.max(current.updatedAt, this.now()) });
  }
}
