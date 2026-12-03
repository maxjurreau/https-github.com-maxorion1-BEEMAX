import type { Kernel } from "./index.js";
import type { RuntimeState } from "./RuntimeState.js";

export interface KernelLifecycleManager {
  start(): Promise<void>;
  stop(): Promise<void>;
  status(): RuntimeState;
}

/** Owns lifecycle calls to an existing Kernel and reports their outcomes. */
export class KernelRuntimeManager implements KernelLifecycleManager {
  private state: RuntimeState = { active: false, health: "HEALTHY" };
  private transitioning = false;

  constructor(private readonly kernel: Kernel, private readonly now: () => number = Date.now) {
    this.state.active = kernel.running;
  }

  async start(): Promise<void> {
    if (this.transitioning) throw new Error("Kernel transitioning");
    if (this.state.active) return;
    this.transitioning = true;
    try {
      await this.kernel.boot();
      this.state = { active: true, startedAt: this.now(), health: "HEALTHY" };
    } catch (error) {
      this.state = { ...this.state, active: this.kernel.running, health: "FAILED" };
      throw error;
    } finally {
      this.transitioning = false;
    }
  }

  async stop(): Promise<void> {
    if (this.transitioning) throw new Error("Kernel transitioning");
    if (!this.state.active) return;
    this.transitioning = true;
    try {
      await this.kernel.shutdown();
      this.state = { ...this.state, active: false, stoppedAt: this.now(), health: "HEALTHY" };
    } catch (error) {
      this.state = { ...this.state, active: this.kernel.running, health: "FAILED" };
      throw error;
    } finally {
      this.transitioning = false;
    }
  }

  status(): RuntimeState {
    return { ...this.state };
  }
}
