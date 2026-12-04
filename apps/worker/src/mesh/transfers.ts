import type { ICVRegistry } from "../icvs/runtime/registry.js";
import type { ICVExecutionService } from "../icvs/runtime/execution.js";
import type { ICVTask, ICVExecutionResult } from "../icvs/runtime/types.js";
import type { MeshTransferResult } from "./packets.js";

export class MeshRouter {
  constructor(private readonly registry: ICVRegistry) {}
  route(capability: string): string | null {
    return this.registry.list().filter((icv) => icv.state === "deployed" && icv.capabilities.includes(capability))
      .sort((a, b) => b.effectiveness - a.effectiveness || a.id.localeCompare(b.id))[0]?.id ?? null;
  }
}

export class MeshTransferService {
  constructor(private readonly router: MeshRouter, private readonly execution: ICVExecutionService) {}
  async transfer(sourceIcv: string, capability: string, task: ICVTask): Promise<{ result: MeshTransferResult; execution?: ICVExecutionResult }> {
    const started = Date.now();
    const targetIcv = this.router.route(capability);
    if (!targetIcv || targetIcv === sourceIcv) return { result: { packetId: crypto.randomUUID(), success: false, latencyMs: Date.now() - started, utilityScore: 0 } };
    const execution = await this.execution.execute(targetIcv, task);
    return { execution, result: { packetId: crypto.randomUUID(), success: execution.success, latencyMs: Date.now() - started,
      utilityScore: execution.success ? execution.confidence : 0 } };
  }
}
