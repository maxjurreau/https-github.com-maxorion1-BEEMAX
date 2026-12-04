import { SimulationEngine } from "../../../../max-core/simulation/engine.js";
import type { SimulationModel } from "../../../../max-core/simulation/engine.js";
import { GatewayError } from "../routes/shared.js";

/** A host-owned, bounded process-local registry of explicitly registered models and their runs. */
export function simulationServices(
  models: ReadonlyMap<string, SimulationModel<Record<string, unknown>>>,
  generateId: () => string = () => crypto.randomUUID(),
) {
  const runs = new Map<string, {
    engine: SimulationEngine<Record<string, unknown>>;
    modelId: string;
    modelVersion: string;
  }>();
  const requireRun = (id: string) => {
    const run = runs.get(id);
    if (!run) throw new GatewayError(404, "Simulation not found");
    return run;
  };
  const summary = (id: string) => {
    const { engine, modelId, modelVersion } = requireRun(id);
    return { id, modelId, modelVersion, tick: engine.tick, state: engine.snapshot };
  };
  const verify = async (id: string) => {
    const { engine: run } = requireRun(id);
    if (run.tick === 0) throw new GatewayError(409, "No simulation records to replay");
    return run.verifyReplay();
  };
  return {
    simulations: {
      async list() { return [...runs.keys()].map(summary); },
      async create(modelId: string) {
        const model = models.get(modelId);
        if (!model) throw new GatewayError(404, "Simulation model not found");
        if (runs.size >= 1000) throw new GatewayError(409, "Simulation capacity reached");
        const id = generateId();
        if (!id || runs.has(id)) throw new GatewayError(409, "Simulation ID collision");
        runs.set(id, { engine: new SimulationEngine(model), modelId: model.id, modelVersion: model.version });
        return summary(id);
      },
      async get(id: string) { return summary(id); },
      async advance(id: string, inputs: Record<string, unknown>) {
        const { engine: run } = requireRun(id);
        if (run.tick >= 1000) throw new GatewayError(409, "Simulation tick limit reached");
        run.advance(inputs);
        return summary(id);
      },
      replay: verify,
    },
    provenance: {
      async get(id: string) { return requireRun(id).engine.exportProvenance(); },
      verify,
    },
  };
}
