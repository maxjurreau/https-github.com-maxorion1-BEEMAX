import { describe, expect, it } from "vitest";
import { ModuleRegistry } from "../../modules/registry";
import { resolveHome, rolePolicy } from "../../security/RolePolicy";
import type { ModuleManifest } from "../../types/module";

const module = (id: string, dependencies: string[] = []): ModuleManifest => ({
  id, name: id, category: "FOUNDATION", owners: ["MAX-GAMES"], usedBy: [], dependencies,
  availability: "PLANNED", description: "Runtime connection not verified",
});

describe("Governor rollout", () => {
  it("changes the Governor landing route while retaining other staff defaults", () => {
    expect(resolveHome("Governor")).toBe("/beemax");
    for (const role of ["Operator", "Admin", "Read Only"]) expect(resolveHome(role)).toBe("/portal/ecosystem");
  });
  it("keeps new privileged controls Governor-only and defaults unknown roles to deny", () => {
    expect(rolePolicy("Governor")).toMatchObject({ canConverse: true, canOperateSimulations: true, canUseArchitect: true });
    for (const role of ["Operator", "Admin", "Read Only", "unknown"]) {
      const policy = rolePolicy(role);
      expect(policy.canUseArchitect).toBe(false);
      expect(policy.canOperateSimulations).toBe(false);
      expect(policy.canConverse).toBe(false);
    }
    expect(rolePolicy("unknown").canViewDomain("MAX-GAMES")).toBe(false);
    expect(rolePolicy("unknown").canViewModule("MAX-SIM")).toBe(false);
  });
  it("resolves declared dependencies, ownership, duplicates and cycles", () => {
    const registry = new ModuleRegistry();
    registry.register(module("C"));
    registry.register(module("B", ["C"]));
    const input = module("A", ["B"]);
    registry.register(input);
    input.dependencies.push("missing");
    expect(registry.resolveDependencies("A").map(({ id }) => id)).toEqual(["C", "B"]);
    expect(registry.byOwner("MAX-GAMES")).toHaveLength(3);
    expect(() => registry.register(module("A"))).toThrow("duplicate");
    registry.register(module("X", ["Y"]));
    registry.register(module("Y", ["X"]));
    expect(() => registry.resolveDependencies("X")).toThrow("cycle");
    registry.register(module("Z", ["missing"]));
    expect(() => registry.resolveDependencies("Z")).toThrow("Unknown module dependency");
  });
});
