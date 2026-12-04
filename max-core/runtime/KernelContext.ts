import type { EventBus } from "../events/EventBus.js";
import type { MessageRouter } from "../messages/MessageRouter.js";
import type { OntologyRegistry } from "../ontology/OntologyRegistry.js";
import type { ObjectRegistry } from "../registry/ObjectRegistry.js";
import type { RuntimeManager } from "./RuntimeManager.js";
import type { ModuleRegistry } from "../modules/ModuleRegistry.js";

export interface KernelContext {
  readonly registry: ObjectRegistry;
  readonly ontology: OntologyRegistry;
  readonly events: EventBus;
  readonly messages: MessageRouter;
  readonly runtime: RuntimeManager;
  readonly modules?: ModuleRegistry;
}
