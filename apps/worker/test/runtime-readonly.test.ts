import { describe, expect, it } from "vitest";
import { Kernel } from "../../../max-core/runtime/index";
import { ProvenanceRecorder } from "../../../max-core/provenance/ProvenanceRecorder";
import { gateway, kernelServices, provenanceEventServices, simulationServices } from "../../../services/api-gateway/src/index";

const basic = {
  domains: { async list() { return []; }, async get() { return null; } },
  runtime: { async status() { return Response.json({}); }, async health() { return Response.json({}); } },
  architect: { async topology() { return Response.json({ nodes: [], edges: [] }); } },
};

describe("read-only runtime gateway", () => {
  it("lists a bound ICV, denies lifecycle mutation, and reports unavailable history", async () => {
    const kernel = new Kernel();
    kernel.icvs.register({ id: "sports", name: "Sports", async initialize() {}, async execute() {}, async shutdown() {} });
    const services = { ...basic, ...kernelServices(kernel) };
    const call = (path: string, method = "GET") => gateway.fetch(new Request(`https://portal.test${path}`, { method }), { services });
    expect(await (await call("/api/icvs")).json()).toMatchObject([{ id: "sports", state: "CREATED" }]);
    for (const action of ["start", "stop", "restart"]) expect((await call(`/api/icvs/sports/${action}`, "POST")).status).toBe(405);
    expect(kernel.runtime.status("sports").state).toBe("CREATED");
    expect((await call("/api/provenance")).status).toBe(503);
    expect((await call("/api/topology")).status).toBe(200);
    expect((await call("/api/topology/", "POST")).status).toBe(405);
  });

  it("returns bound provenance events and preserves simulation provenance on ID collision", async () => {
    const recorder = new ProvenanceRecorder();
    recorder.record({ id: "same", source: "sports", type: "SPORTS.GAME_CREATED", timestamp: 1, entityId: "game", payload: {}, dependencies: [], version: "1" });
    const models = new Map([["counter", { id: "counter", version: "1", initial: { n: 0 } as Record<string, unknown>, dependencies: [], confidence: 1, step: (state: Readonly<Record<string, unknown>>) => ({ n: Number(state.n) + 1 }) }]]);
    const simulations = simulationServices(models, () => "same");
    await simulations.simulations.create("counter");
    const services = { ...basic, ...provenanceEventServices(recorder), ...simulations };
    const call = (path: string) => gateway.fetch(new Request(`https://portal.test${path}`), { services });
    expect(await (await call("/api/provenance")).json()).toMatchObject([{ id: "same", entityId: "game" }]);
    expect(await (await call("/api/provenance/same")).json()).toMatchObject({ modelId: "counter", records: [] });
    expect((await call("/api/provenance/missing")).status).toBe(404);
  });
});
