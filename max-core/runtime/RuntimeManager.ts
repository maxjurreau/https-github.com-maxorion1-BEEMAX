import type { ICV } from "../icv/ICV.js";
import type { KernelContext } from "./KernelContext.js";

export { KernelRuntimeManager, type KernelLifecycleManager } from "./KernelRuntimeManager.js";

export interface RuntimeStatus {
  id: string;
  state: "CREATED" | "RUNNING" | "STOPPED" | "FAILED";
  startedAt?: number;
  updatedAt: number;
}

export interface RuntimeManager {
  start(id: string): Promise<void>;
  stop(id: string): Promise<void>;
  restart(id: string): Promise<void>;
  status(id: string): RuntimeStatus;
  list(): RuntimeStatus[];
  hasTransitions?(): boolean;
}

export class ICVRuntimeManager implements RuntimeManager {
  readonly context: KernelContext;
  private readonly states = new Map<string, RuntimeStatus>();
  private readonly transitioning = new Set<string>();

  constructor(
    services: Omit<KernelContext, "runtime">,
    private readonly lookup: (id: string) => ICV | undefined,
    private readonly now: () => number = Date.now,
  ) {
    this.context = Object.freeze({ ...services, runtime: this });
  }

  track(id: string): void {
    if (this.states.has(id)) throw new Error(`Duplicate ICV ID: ${id}`);
    this.states.set(id, { id, state: "CREATED", updatedAt: this.now() });
  }

  start(id: string): Promise<void> {
    return this.transition(id, async (icv, current) => {
      if (current.state === "FAILED")
        throw new Error(`Stop or restart failed ICV ${id} before starting it again`);
      if (current.state !== "RUNNING") await this.initialize(icv, current);
    });
  }

  stop(id: string): Promise<void> {
    return this.transition(id, async (icv, current) => {
      await this.shutdown(icv, current);
    });
  }

  restart(id: string): Promise<void> {
    return this.transition(id, async (icv, current) => {
      const stopped = await this.shutdown(icv, current);
      await this.initialize(icv, stopped);
    });
  }

  status(id: string): RuntimeStatus {
    const state = this.states.get(id);
    if (!state) throw new Error(`ICV ${id} not found`);
    return { ...state };
  }

  list(): RuntimeStatus[] {
    return [...this.states.values()].map((state) => ({ ...state }));
  }

  hasTransitions(): boolean { return this.transitioning.size > 0; }

  private async transition(
    id: string,
    run: (icv: ICV, current: RuntimeStatus) => Promise<void>,
  ): Promise<void> {
    const current = this.status(id);
    const icv = this.lookup(id);
    if (!icv) throw new Error(`ICV ${id} not found`);
    if (this.transitioning.has(id)) throw new Error(`ICV ${id} is transitioning`);
    this.transitioning.add(id);
    try {
      await run(icv, current);
    } finally {
      this.transitioning.delete(id);
    }
  }

  private async initialize(icv: ICV, current: RuntimeStatus): Promise<void> {
    try {
      await icv.initialize(this.context);
      const now = this.now();
      this.states.set(current.id, { id: current.id, state: "RUNNING", updatedAt: now, startedAt: now });
    } catch (error) {
      this.failed(current);
      throw error;
    }
  }

  private async shutdown(icv: ICV, current: RuntimeStatus): Promise<RuntimeStatus> {
    if (current.state === "STOPPED") return current;
    try {
      if (current.state !== "CREATED") await icv.shutdown();
      const stopped: RuntimeStatus = { ...current, state: "STOPPED", updatedAt: this.now() };
      this.states.set(current.id, stopped);
      return stopped;
    } catch (error) {
      this.failed(current);
      throw error;
    }
  }

  private failed(current: RuntimeStatus): void {
    this.states.set(current.id, { ...current, state: "FAILED", updatedAt: this.now() });
  }
}
