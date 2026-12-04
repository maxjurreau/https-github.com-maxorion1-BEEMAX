import { InMemoryEventBus } from "../events/EventBus.js";
import { InMemoryMessageRouter } from "../messages/MessageRouter.js";
import { InMemoryOntologyRegistry } from "../ontology/OntologyRegistry.js";
import type { KernelContext } from "../runtime/KernelContext.js";
import { ICVRuntimeManager, type RuntimeManager } from "../runtime/RuntimeManager.js";
import { InMemoryObjectRegistry } from "./ObjectRegistry.js";
import type { ICV } from "../icv/ICV.js";
import type { ICVRegistry } from "./ICVRegistry.js";

export class ICVRegistryImpl implements ICVRegistry {
  private readonly icvs = new Map<string, ICV>();

  private readonly manager: ICVRuntimeManager;
  readonly runtime: RuntimeManager;
  readonly context: KernelContext;

  constructor(services: Omit<KernelContext, "runtime"> = {
    registry: new InMemoryObjectRegistry(),
    ontology: new InMemoryOntologyRegistry(),
    events: new InMemoryEventBus(),
    messages: new InMemoryMessageRouter(),
  }) {
    this.manager = new ICVRuntimeManager(services, (id) => this.get(id));
    this.runtime = this.manager;
    this.context = this.manager.context;
  }

  register(icv: ICV): void {
    const { id, name, initialize, execute, shutdown } = icv;
    if (typeof id !== "string" || !id.trim() || typeof name !== "string" || !name.trim() ||
        typeof initialize !== "function" || typeof execute !== "function" ||
        typeof shutdown !== "function")
      throw new TypeError("Invalid ICV registration");
    if (this.icvs.has(id)) throw new Error(`Duplicate ICV ID: ${id}`);
    this.manager.track(id);
    this.icvs.set(id, icv);
  }

  async start(id: string): Promise<void> {
    await this.runtime.start(id);
  }

  async stop(id: string): Promise<void> {
    await this.runtime.stop(id);
  }

  get(id: string): ICV | undefined {
    return this.icvs.get(id);
  }

  list(): ICV[] {
    return [...this.icvs.values()];
  }
}
