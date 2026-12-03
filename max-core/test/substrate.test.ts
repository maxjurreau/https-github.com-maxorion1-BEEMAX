import { describe, expect, it } from "vitest";
import {
  IdentityEngine, InMemoryObjectRegistry, InMemoryOntologyRegistry, Kernel,
  KernelRuntimeManager, SportsObject,
  type Identity, type ObjectRegistry, type OntologyRegistry, type KernelLifecycleManager,
} from "../index.js";

const identity: Identity = {
  id: "sports-1", type: "sports", version: "1", lineage: ["source-1"],
  status: "active", createdAt: 100, updatedAt: 100,
};

describe("minimal substrate", () => {
  it("copies and validates caller-supplied identity data", () => {
    const source = { ...identity, lineage: [...identity.lineage] };
    const created = new IdentityEngine().create(source);
    source.lineage.push("later");
    expect(created).toEqual(identity);
    expect(() => new IdentityEngine().create({ ...identity, id: " " })).toThrow();
    expect(() => new IdentityEngine().create({ ...identity, updatedAt: 99 })).toThrow();
  });

  it("holds object state, relationships and verification and registers by stable identity", () => {
    const object = new SportsObject(new IdentityEngine().create(identity));
    object.team = "MAX";
    object.updateState("score", 2);
    object.updateState("__proto__", "value");
    object.addRelationship({ targetId: "league-1", relationType: "member" });
    object.verify({ status: "PASS", confidence: 0.9, timestamp: 101 });
    expect(object.team).toBe("MAX");
    expect(object.state).toMatchObject({ score: 2, ["__proto__"]: "value" });
    expect(Object.getPrototypeOf(object.state)).toBe(Object.prototype);
    expect(object.relationships[0]?.targetId).toBe("league-1");
    expect(object.verification?.status).toBe("PASS");

    const registry: ObjectRegistry = new InMemoryObjectRegistry();
    registry.register(object);
    expect(registry.get(identity.id)).toBe(object);
    expect(() => registry.register(object)).toThrow("Duplicate");
    registry.list().pop();
    expect(registry.list()).toEqual([object]);
    registry.unregister(identity.id);
    expect(registry.get(identity.id)).toBeUndefined();
  });

  it("registers ontology definitions without exposing stored definitions to mutation", () => {
    const registry: OntologyRegistry = new InMemoryOntologyRegistry();
    const definition = { type: "sports", parentType: "universe" };
    registry.register(definition);
    definition.parentType = "changed";
    const result = registry.get("sports")!;
    result.type = "changed";
    expect(registry.list()).toEqual([{ type: "sports", parentType: "universe" }]);
    expect(() => registry.register({ type: "sports" })).toThrow("Duplicate");
    expect(registry.get("missing")).toBeUndefined();
  });

  it("delegates lifecycle to the existing kernel and returns detached status", async () => {
    let time = 100;
    const calls: string[] = [];
    const kernel = new Kernel();
    kernel.ontology.register({ type: "sports" });
    const object = new SportsObject(kernel.identities.create(identity));
    kernel.objects.register(object);
    expect(kernel.objects.get(identity.id)).toBe(object);
    expect(kernel.ontology.get(object.identity.type)).toEqual({ type: "sports" });
    kernel.services.register("test", { start: () => { calls.push("start"); }, stop: () => { calls.push("stop"); } });
    const runtime: KernelLifecycleManager = new KernelRuntimeManager(kernel, () => time);
    await runtime.start();
    await runtime.start();
    expect(runtime.status()).toEqual({ active: true, startedAt: 100, health: "HEALTHY" });
    runtime.status().active = false;
    expect(runtime.status().active).toBe(true);
    time = 200;
    await runtime.stop();
    expect(runtime.status()).toEqual({ active: false, startedAt: 100, stoppedAt: 200, health: "HEALTHY" });
    expect(calls).toEqual(["start", "stop"]);
  });

  it("reports lifecycle failures and rejects overlapping transitions", async () => {
    const kernel = new Kernel();
    kernel.services.register("failing", { start: async () => { throw new Error("failure"); }, stop() {} });
    const runtime = new KernelRuntimeManager(kernel);
    const start = runtime.start();
    await expect(runtime.stop()).rejects.toThrow("transitioning");
    await expect(start).rejects.toThrow("failure");
    expect(runtime.status()).toEqual({ active: false, health: "FAILED" });
  });

  it("can manage an already running kernel without inventing a start timestamp", async () => {
    const kernel = new Kernel();
    await kernel.boot();
    const runtime = new KernelRuntimeManager(kernel, () => 200);
    expect(runtime.status()).toEqual({ active: true, health: "HEALTHY" });
    await runtime.stop();
    expect(runtime.status()).toEqual({ active: false, stoppedAt: 200, health: "HEALTHY" });
    expect(kernel.running).toBe(false);
  });
});
