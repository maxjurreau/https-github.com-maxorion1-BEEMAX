import type { Identity } from "../identity/Identity.js";
import type { ValidationResult, Validator } from "./Validator.js";

export class IdentityValidator implements Validator<Identity> {
  validate(value: unknown): ValidationResult {
    if (!value || typeof value !== "object")
      return { valid: false, errors: ["Identity must be an object"] };

    const identity = value as Partial<Identity>;
    const errors: string[] = [];
    for (const field of ["id", "type", "version", "status"] as const) {
      const entry = identity[field];
      if (typeof entry !== "string" || !entry.trim())
        errors.push(`Identity ${field} required`);
    }
    if (!Array.isArray(identity.lineage) ||
        !Array.from(identity.lineage).every((id) => typeof id === "string" && id.trim()))
      errors.push("Identity lineage must contain non-empty strings");
    if (typeof identity.createdAt !== "number" || !Number.isFinite(identity.createdAt) ||
        typeof identity.updatedAt !== "number" || !Number.isFinite(identity.updatedAt) ||
        identity.updatedAt < identity.createdAt)
      errors.push("Invalid identity timestamps");

    return { valid: errors.length === 0, errors };
  }

  assert(value: unknown): asserts value is Identity {
    const { valid, errors } = this.validate(value);
    if (!valid) throw new TypeError(errors.join("; "));
  }
}
