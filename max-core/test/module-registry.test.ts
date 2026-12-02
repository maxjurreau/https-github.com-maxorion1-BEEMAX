import { describe, expect, it } from "vitest";
import { Kernel, ModuleRegistryImpl, type ModuleManifest } from "../index.js";

const module = (id: string, dependencies: string[] = [], capabilities: string[] = []): ModuleManifest => ({
  id, name: id, version: "1", category: "FOUNDATION", status: "ACTIVE", description: "",
  dependencies: dependencies.map((moduleId) => ({ moduleId, required: true })),
  capabilities: capabilities.map((id) => ({ id, name: id, description: "" })), domains: [], routes: [],
});

describe("runtime module registry", () => {
  it("registers, discovers by capability and returns independent manifests", () => {
    const kernel = new Kernel();
    const a = module("sports", [], ["game"]);
    kernel.modules.register(a);
    a.capabilities.push({ id: "changed", name: "Changed", description: "" });
    expect(kernel.context.modules).toBe(kernel.modules);
    expect(kernel.modules.get("sports")?.capabilities.map(({ id }) => id)).toEqual(["game"]);
    const found = kernel.modules.resolveCapability("game");
    expect(found.map(({ id }) => id)).toEqual(["sports"]);
    found[0]!.capabilities.length = 0;
    expect(kernel.modules.list()[0]!.capabilities.map(({ id }) => id)).toEqual(["game"]);
    expect(() => kernel.modules.register(a)).toThrow("Duplicate");
    kernel.modules.unregister("sports");
    expect(kernel.modules.get("sports")).toBeUndefined();
  });

  it("skips an absent optional dependency and checks versions when installed", () => {
    const registry = new ModuleRegistryImpl();
    registry.register({ ...module("sports"), dependencies: [{ moduleId: "feed", required: false, version: "2" }] });
    expect(registry.resolveDependencies("sports")).toEqual([]);
    registry.register(module("feed"));
    expect(() => registry.resolveDependencies("sports")).toThrow("Module version mismatch");
  });

  it("resolves dependencies in order and detects missing entries and cycles", () => {
    const registry = new ModuleRegistryImpl();
    registry.register(module("base"));
    registry.register(module("physics", ["base"]));
    registry.register(module("sports", ["physics", "base"]));
    expect(registry.resolveDependencies("sports").map(({ id }) => id)).toEqual(["base", "physics"]);
    registry.unregister("base");
    expect(() => registry.resolveDependencies("sports")).toThrow("Module not found: base");
    registry.register(module("base", ["sports"]));
    expect(() => registry.resolveDependencies("sports")).toThrow("cycle");
  });
});
