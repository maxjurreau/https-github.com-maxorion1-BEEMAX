import type { ModuleManifest } from "../../modules/ModuleManifest.js";
import type { OntologyDefinition } from "../../ontology/OntologyRegistry.js";
import type { UniverseObjectData } from "../../objects/UniverseObject.js";
import type { RuntimeStatus } from "../RuntimeManager.js";

export interface SnapshotICV {
  id: string;
  name: string;
  status: RuntimeStatus;
  state?: unknown;
}

/** An explicit, host-owned value. It does not persist itself. */
export interface RuntimeSnapshot {
  schemaVersion: 1;
  capturedAt: number;
  kernelRunning: boolean;
  objects: UniverseObjectData[];
  ontology: OntologyDefinition[];
  modules: ModuleManifest[];
  icvs: SnapshotICV[];
}
