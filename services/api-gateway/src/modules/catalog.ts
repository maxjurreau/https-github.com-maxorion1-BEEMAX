import type { ModuleCategory, ModuleManifest } from "./types.js";

const specs: ReadonlyArray<readonly [string, ModuleCategory]> = [
  ["MAX-IDENTITY", "FOUNDATION"], ["MAX-MEMORY", "FOUNDATION"],
  ["MAX-ONTOLOGY", "FOUNDATION"], ["MAX-GOVERNANCE", "FOUNDATION"],
  ["MAX-MATH", "COMPUTATION"], ["MAX-PHYSICS", "COMPUTATION"],
  ["MAX-SIM", "COMPUTATION"], ["MAX-COMPUTE", "COMPUTATION"],
  ["MAX-VIEW", "INTELLIGENCE"], ["MAX-REASONING", "INTELLIGENCE"],
  ["MAX-RENDER", "INTELLIGENCE"], ["MAX-KNOWLEDGE", "INTELLIGENCE"],
  ["MAX-REALITY", "INTELLIGENCE"],
];

/** Product catalog, not runtime discovery or evidence that a module is deployed. */
export function listModules(): ModuleManifest[] {
  const gameModules = new Set(["MAX-SIM", "MAX-PHYSICS", "MAX-VIEW", "MAX-RENDER"]);
  return specs.map(([id, category]) => ({
    id, name: id, category,
    owners: [],
    usedBy: gameModules.has(id) ? ["MAX-GAMES"] : [],
    dependencies: [],
    availability: id === "MAX-SIM" ? "READ_ONLY" : "PLANNED",
    description: id === "MAX-SIM" ? "Recorded scenario viewer" : "Runtime connection not verified",
  }));
}

export function getModule(id: string): ModuleManifest | undefined {
  return listModules().find((module) => module.id === id.toUpperCase());
}
