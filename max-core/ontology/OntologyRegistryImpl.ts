import type { OntologyDefinition, OntologyRegistry } from "./OntologyRegistry.js";

/** In-memory definitions; parent types can be registered in any order. */
export class OntologyRegistryImpl implements OntologyRegistry {
  private readonly definitions = new Map<string, OntologyDefinition>();

  register(definition: OntologyDefinition): void {
    if (typeof definition.type !== "string" || !definition.type.trim()) throw new TypeError("Ontology type is required");
    if (this.definitions.has(definition.type)) throw new Error("Duplicate ontology type");
    this.definitions.set(definition.type, { ...definition });
  }

  get(type: string): OntologyDefinition | undefined {
    const definition = this.definitions.get(type);
    return definition && { ...definition };
  }

  list(): OntologyDefinition[] {
    return [...this.definitions.values()].map((definition) => ({ ...definition }));
  }

  exists(type: string): boolean {
    return this.definitions.has(type);
  }
}
