import type { ObjectRegistry } from "./ObjectRegistry.js";
import type { UniverseObject } from "../objects/UniverseObject.js";
import { IdentityValidator } from "../validation/IdentityValidator.js";

const validator: IdentityValidator = new IdentityValidator();

/** Stores object references by identity ID. IDs must remain stable while registered. */
export class ObjectRegistryImpl implements ObjectRegistry {
  private readonly objects = new Map<string, UniverseObject>();

  register(object: UniverseObject): void {
    validator.assert(object.identity);
    const id = object.identity.id;
    if (this.objects.has(id)) throw new Error("Duplicate object identity id");
    this.objects.set(id, object);
  }

  unregister(id: string): void {
    this.objects.delete(id);
  }

  get(id: string): UniverseObject | undefined {
    return this.objects.get(id);
  }

  list(): UniverseObject[] {
    return [...this.objects.values()];
  }

  clear(): void {
    this.objects.clear();
  }

  size(): number {
    return this.objects.size;
  }
}
