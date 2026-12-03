export interface OntologyDefinition {
  type: string;
  parentType?: string;
}

export interface OntologyRegistry {
  register(definition: OntologyDefinition): void;
  get(type: string): OntologyDefinition | undefined;
  list(): OntologyDefinition[];
}

export { OntologyRegistryImpl as InMemoryOntologyRegistry } from "./OntologyRegistryImpl.js";
