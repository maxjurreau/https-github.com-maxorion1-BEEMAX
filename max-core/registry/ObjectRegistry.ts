import type { UniverseObject } from "../objects/UniverseObject.js";

export interface ObjectRegistry {
  register(object: UniverseObject): void;
  unregister(id: string): void;
  get(id: string): UniverseObject | undefined;
  list(): UniverseObject[];
}

export { ObjectRegistryImpl as InMemoryObjectRegistry } from "./ObjectRegistryImpl.js";
