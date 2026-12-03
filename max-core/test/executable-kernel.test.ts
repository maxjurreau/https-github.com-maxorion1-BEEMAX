import { describe, expect, it } from "vitest";
import {
  IdentityEngine, IdentityValidator, Kernel, ObjectFactory, SportsObject,
} from "../index.js";

describe("executable kernel", () => {
  it("generates distinct IDs and preserves ordered lineage across forks", () => {
    const engine = new IdentityEngine();
    const root = engine.create("SportsObject");
    const child = engine.fork(root);
    const leaf = engine.fork(child);
    expect(root).toMatchObject({ type: "SportsObject", version: "1.0.0", status: "ACTIVE", lineage: [] });
    expect(root.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(new Set([root.id, child.id, leaf.id]).size).toBe(3);
    expect(leaf.lineage).toEqual([root.id, child.id]);
    expect(child.lineage).toEqual([root.id]);
  });

  it("updates timestamps without changing or sharing identity data", () => {
    let time = 100;
    const engine = new IdentityEngine(() => "id", () => time);
    const original = engine.create("sports", "2");
    time = 200;
    const updated = engine.update(original);
    expect(updated).toEqual({ ...original, updatedAt: 200 });
    expect(original.updatedAt).toBe(100);
    expect(updated.lineage).not.toBe(original.lineage);
    time = 150;
    expect(engine.update(updated).updatedAt).toBe(200);
  });

  it("validates identity before registration and exposes registry helpers", () => {
    const kernel = new Kernel();
    kernel.ontology.register({ type: "sports" });
    expect(kernel.ontology.exists("sports")).toBe(true);
    expect(kernel.ontology.exists("missing")).toBe(false);
    const identity = kernel.identities.create("sports");
    const invalid = { ...identity, id: " ", type: "" };
    expect(new IdentityValidator().validate(invalid)).toMatchObject({
      valid: false, errors: ["Identity id required", "Identity type required"],
    });
    expect(() => kernel.objects.register(new SportsObject(invalid))).toThrow("Identity id required");
    expect(kernel.objects.size()).toBe(0);
    kernel.objects.register(new SportsObject(identity));
    expect(kernel.objects.size()).toBe(1);
    kernel.objects.clear();
    expect(kernel.objects.get(identity.id)).toBeUndefined();
  });

  it("runs ICV lifecycle hooks for a registered component", async () => {
    const { icvs } = new Kernel();
    const calls: string[] = [];
    const icv = {
      id: "worker", name: "Example",
      async initialize() { calls.push("initialize"); },
      async execute() { calls.push("execute"); },
      async shutdown() { calls.push("shutdown"); },
    };
    icvs.register(icv);
    await icvs.start(icv.id);
    await icvs.get(icv.id)?.execute();
    await icvs.stop(icv.id);
    expect(calls).toEqual(["initialize", "execute", "shutdown"]);
    expect(icvs.list()).toEqual([icv]);
    expect(() => icvs.register(icv)).toThrow("Duplicate");
    await expect(icvs.start("missing")).rejects.toThrow("not found");
    await expect(icvs.stop("missing")).rejects.toThrow("not found");
  });

  it("restores a derived object with independent data and its prototype intact", () => {
    const object = new SportsObject(new IdentityEngine().create("SportsObject"));
    object.team = "MAX";
    object.metadata = { source: { id: "match-1" } };
    object.addRelationship({ targetId: "league-1", relationType: "member" });
    object.verify({ status: "PASS", confidence: 0.9, timestamp: 101 });
    const data = JSON.parse(object.serialize());
    const restored = ObjectFactory.fromJSON(SportsObject, { ...data, serialize: "ignored" });
    expect(restored).toBeInstanceOf(SportsObject);
    expect(restored.team).toBe("MAX");
    expect(restored.serialize()).toBe(object.serialize());
    data.metadata.source.id = "changed";
    expect(restored.metadata).toEqual({ source: { id: "match-1" } });
  });

  it("rejects malformed records and refuses lossy serialization", () => {
    const object = new SportsObject(new IdentityEngine().create("SportsObject"));
    const data = object.toJSON();
    expect(ObjectFactory.fromJSON(SportsObject, data).verification).toBeUndefined();
    expect(() => ObjectFactory.fromJSON(SportsObject, { ...data, relationships: [null] })).toThrow("relationships");
    expect(() => ObjectFactory.fromJSON(SportsObject, { ...data, verification: { status: "PASS", confidence: 2 } })).toThrow("verification");
    object.updateState("score", Infinity);
    expect(() => object.serialize()).toThrow("JSON data");
  });
});
