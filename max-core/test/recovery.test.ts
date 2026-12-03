import { describe, expect, it, vi } from "vitest";
import { captureRuntimeSnapshot, restoreRuntimeSnapshot, ICVSports, Kernel, SportsObject,
  type ICV, type RecoveryFactories } from "../index.js";

describe("runtime recovery policy", () => {
  it("restores objects, topology, modules and sports data without starting ICVs", async () => {
    const kernel = new Kernel();
    kernel.ontology.register({ type: "sports" });
    const object = new SportsObject(kernel.identities.create("sports"));
    object.team = "MAX";
    object.addRelationship({ targetId: "league-1", relationType: "member" });
    kernel.objects.register(object);
    kernel.modules.register({ id: "sports", name: "Sports", version: "1", category: "FOUNDATION", status: "INSTALLED", description: "", dependencies: [], capabilities: [{ id: "game", name: "Game", description: "" }], domains: ["MAX-SPORTS"], routes: [] });
    const sports = new ICVSports();
    kernel.icvs.register(sports);
    await kernel.runtime.start(sports.id);
    await sports.registerGame({ id: "game", homeTeam: "MAX", awayTeam: "OPP", status: "SCHEDULED", homeScore: 0, awayScore: 0 });
    await sports.updateGame("game", { homeScore: 2 });
    const snapshot = captureRuntimeSnapshot(kernel, () => 123);
    expect(snapshot.icvs[0]?.status.state).toBe("RUNNING");
    const initialize = vi.fn(async () => {});
    const factories: RecoveryFactories = {
      objects: new Map([["sports", SportsObject]]),
      icvs: new Map([[sports.id, () => { const restored = new ICVSports(); const original = restored.initialize.bind(restored); restored.initialize = async (context) => { await initialize(); await original(context); }; return restored; }]]),
    };
    const restored = await restoreRuntimeSnapshot(snapshot, factories);
    expect(restored.running).toBe(false);
    expect(restored.runtime.status(sports.id).state).toBe("STOPPED");
    expect(initialize).not.toHaveBeenCalled();
    expect(restored.ontology.get("sports")).toEqual({ type: "sports" });
    expect(restored.modules.resolveCapabilities("game").map(({ id }) => id)).toEqual(["sports"]);
    expect(restored.objects.get(object.identity.id)?.relationships).toEqual([{ targetId: "league-1", relationType: "member" }]);
    expect((restored.icvs.get(sports.id) as ICVSports).getGame("game")).toMatchObject({ homeScore: 2, status: "IN_PROGRESS" });
    await restored.runtime.start(sports.id);
    expect(initialize).toHaveBeenCalledOnce();
  });

  it("rejects missing factories and captures neither transitions nor in-flight games", async () => {
    const kernel = new Kernel();
    let finish!: () => void;
    const gate = new Promise<void>((resolve) => { finish = resolve; });
    const worker: ICV = { id: "worker", name: "Worker", async initialize() { await gate; }, async execute() {}, async shutdown() {} };
    kernel.icvs.register(worker);
    const starting = kernel.runtime.start(worker.id);
    expect(() => captureRuntimeSnapshot(kernel)).toThrow("transitions");
    finish();
    await starting;
    const snapshot = captureRuntimeSnapshot(kernel);
    await expect(restoreRuntimeSnapshot(snapshot, { icvs: new Map(), objects: new Map() })).rejects.toThrow("No ICV factory");

    const sportsKernel = new Kernel();
    const sports = new ICVSports();
    let release!: () => void;
    let entered!: () => void;
    const delivering = new Promise<void>((resolve) => { entered = resolve; });
    const hold = new Promise<void>((resolve) => { release = resolve; });
    sportsKernel.events.subscribe("SPORTS.GAME_CREATED", async () => { entered(); await hold; });
    sportsKernel.icvs.register(sports);
    await sportsKernel.runtime.start(sports.id);
    const registering = sports.registerGame({ id: "game", homeTeam: "A", awayTeam: "B", status: "SCHEDULED", homeScore: 0, awayScore: 0 });
    await delivering;
    expect(() => captureRuntimeSnapshot(sportsKernel)).toThrow("operations are pending");
    release();
    await registering;
  });
});
