import type { ModuleManifest } from "../types/module";

/** A registry of declared modules; it does not infer runtime health. */
export class ModuleRegistry {
  private readonly modules = new Map<string, ModuleManifest>();

  register(manifest: ModuleManifest): void {
    if (!manifest.id.trim() || this.modules.has(manifest.id))
      throw new Error("Missing or duplicate module ID");
    this.modules.set(manifest.id, { ...manifest, owners: [...manifest.owners], usedBy: [...manifest.usedBy], dependencies: [...manifest.dependencies] });
  }

  get(id: string): ModuleManifest | undefined {
    const module = this.modules.get(id);
    return module && { ...module, owners: [...module.owners], usedBy: [...module.usedBy], dependencies: [...module.dependencies] };
  }

  list(): ModuleManifest[] {
    return [...this.modules.keys()].map((id) => this.get(id)!);
  }

  byOwner(owner: string): ModuleManifest[] {
    return this.list().filter((module) => module.owners.includes(owner));
  }

  resolveDependencies(id: string): ModuleManifest[] {
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const result: ModuleManifest[] = [];
    const visit = (key: string) => {
      if (visiting.has(key)) throw new Error(`Module dependency cycle at ${key}`);
      if (visited.has(key)) return;
      const module = this.get(key);
      if (!module) throw new Error(`Unknown module dependency: ${key}`);
      visiting.add(key);
      for (const dependency of module.dependencies) visit(dependency);
      visiting.delete(key);
      visited.add(key);
      if (key !== id) result.push(module);
    };
    visit(id);
    return result;
  }
}
