import { copyJson } from "../state/value.js";
import type { ModuleManifest } from "./ModuleManifest.js";
import type { ModuleRegistry } from "./ModuleRegistry.js";

/** Runtime declarations are independent of the Portal's product catalog. */
export class ModuleRegistryImpl implements ModuleRegistry {
  private readonly modules = new Map<string, ModuleManifest>();

  register(manifest: ModuleManifest): void {
    if (!manifest || [manifest.id, manifest.name, manifest.version, manifest.category, manifest.status]
      .some((value) => typeof value !== "string" || !value.trim())) throw new TypeError("Invalid module manifest");
    if (!["FOUNDATION", "COMPUTATION", "INTELLIGENCE", "VISUALIZATION"].includes(manifest.category) ||
        !["PLANNED", "INSTALLED", "ACTIVE", "UNAVAILABLE"].includes(manifest.status) ||
        typeof manifest.description !== "string" ||
        !Array.isArray(manifest.capabilities) || !Array.from(manifest.capabilities).every((c) =>
          c && typeof c.id === "string" && c.id.trim() && typeof c.name === "string" && c.name.trim() && typeof c.description === "string") ||
        !Array.isArray(manifest.dependencies) || !Array.from(manifest.dependencies).every((d) =>
          d && typeof d.moduleId === "string" && d.moduleId.trim() && typeof d.required === "boolean" &&
          (d.version === undefined || (typeof d.version === "string" && d.version.trim()))))
      throw new TypeError("Invalid module manifest");
    for (const values of [manifest.domains, manifest.routes]) {
      if (!Array.isArray(values) || values.some((value) => typeof value !== "string" || !value.trim()))
        throw new TypeError("Invalid module manifest list");
    }
    if (this.modules.has(manifest.id)) throw new Error(`Duplicate module: ${manifest.id}`);
    this.modules.set(manifest.id, copyJson(manifest));
  }

  unregister(id: string): void { this.modules.delete(id); }
  get(id: string): ModuleManifest | undefined {
    const manifest = this.modules.get(id);
    return manifest && copyJson(manifest);
  }
  list(): ModuleManifest[] { return [...this.modules.values()].map((manifest) => copyJson(manifest)); }
  resolveCapabilities(capability: string): ModuleManifest[] {
    return this.resolveCapability(capability);
  }
  resolveCapability(capability: string): ModuleManifest[] {
    return this.list().filter((module) => module.capabilities.some(({ id }) => id === capability));
  }
  resolveDependencies(id: string): ModuleManifest[] {
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const result: ModuleManifest[] = [];
    const visit = (key: string) => {
      if (visiting.has(key)) throw new Error(`Module dependency cycle: ${key}`);
      if (visited.has(key)) return;
      const module = this.get(key);
      if (!module) throw new Error(`Module not found: ${key}`);
      visiting.add(key);
      for (const dependency of module.dependencies) {
        const target = this.modules.get(dependency.moduleId);
        if (!target && !dependency.required) continue;
        if (target && dependency.version !== undefined && target.version !== dependency.version)
          throw new Error(`Module version mismatch: ${dependency.moduleId}`);
        visit(dependency.moduleId);
      }
      visiting.delete(key);
      visited.add(key);
      if (key !== id) result.push(module);
    };
    visit(id);
    return result;
  }
}
