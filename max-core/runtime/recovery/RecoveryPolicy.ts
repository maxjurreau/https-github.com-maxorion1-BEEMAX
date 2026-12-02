import { copyJson } from "../../state/value.js";
import { ObjectFactory } from "../../objects/ObjectFactory.js";
import type { UniverseObject } from "../../objects/UniverseObject.js";
import type { Identity } from "../../identity/Identity.js";
import type { ICV } from "../../icv/ICV.js";
import { Kernel } from "../index.js";
import type { RuntimeSnapshot, SnapshotICV } from "./RuntimeSnapshot.js";

export interface SnapshotStatefulICV extends ICV {
  snapshotState(): unknown;
  restoreState(state: unknown): void;
}
type ObjectConstructor = new (identity: Identity) => UniverseObject;
export interface RecoveryFactories {
  /** Factories must return fresh, stopped instances without starting external work. */
  icvs: ReadonlyMap<string, () => ICV>;
  objects: ReadonlyMap<string, ObjectConstructor>;
}

function stateful(icv: ICV): icv is SnapshotStatefulICV {
  const candidate = icv as Partial<SnapshotStatefulICV>;
  if ((typeof candidate.snapshotState === "function") !== (typeof candidate.restoreState === "function"))
    throw new TypeError("ICV must provide both snapshotState and restoreState");
  return typeof candidate.snapshotState === "function";
}

/** Capture registered objects, ontology, module declarations, ICVs and optional ICV state. */
export function captureRuntimeSnapshot(kernel: Kernel, now: () => number = Date.now): RuntimeSnapshot {
  if (kernel.runtime.hasTransitions?.()) throw new Error("Cannot snapshot during ICV lifecycle transitions");
  const capturedAt = now();
  if (!Number.isFinite(capturedAt) || capturedAt < 0) throw new TypeError("Invalid snapshot time");
  const icvs: SnapshotICV[] = kernel.icvs.list().map((icv) => ({
    id: icv.id, name: icv.name, status: kernel.runtime.status(icv.id),
    ...(stateful(icv) ? { state: copyJson(icv.snapshotState()) } : {}),
  }));
  return copyJson({ schemaVersion: 1 as const, capturedAt, kernelRunning: kernel.running,
    objects: kernel.objects.list().map((object) => object.toJSON()), ontology: kernel.ontology.list(),
    modules: kernel.modules.list(), icvs });
}

/** Rebuild a fresh stopped kernel. Factories and durable storage are supplied by the host. */
export async function restoreRuntimeSnapshot(input: RuntimeSnapshot, factories: RecoveryFactories): Promise<Kernel> {
  const snapshot = copyJson(input);
  if (!snapshot || snapshot.schemaVersion !== 1 || !Number.isFinite(snapshot.capturedAt) || snapshot.capturedAt < 0 ||
      typeof snapshot.kernelRunning !== "boolean" || !Array.isArray(snapshot.objects) || !Array.isArray(snapshot.ontology) ||
      !Array.isArray(snapshot.modules) || !Array.isArray(snapshot.icvs)) throw new TypeError("Invalid runtime snapshot");
  const kernel = new Kernel();
  for (const definition of snapshot.ontology) kernel.ontology.register(definition);
  for (const manifest of snapshot.modules) kernel.modules.register(manifest);
  for (const object of snapshot.objects) {
    const type = object?.identity?.type;
    const cls = factories.objects.get(type);
    if (!cls) throw new Error(`No object factory for ${type}`);
    kernel.objects.register(ObjectFactory.fromJSON(cls, object));
  }
  for (const descriptor of snapshot.icvs) {
    if (!descriptor || typeof descriptor.id !== "string" || !descriptor.id.trim() ||
        typeof descriptor.name !== "string" || !descriptor.name.trim() || !descriptor.status ||
        descriptor.status.id !== descriptor.id ||
        !["CREATED", "RUNNING", "STOPPED", "FAILED"].includes(descriptor.status.state) ||
        !Number.isFinite(descriptor.status.updatedAt)) throw new TypeError("Invalid ICV snapshot");
    const factory = factories.icvs.get(descriptor.id);
    if (!factory) throw new Error(`No ICV factory for ${descriptor.id}`);
    const icv = factory();
    if (icv.id !== descriptor.id || icv.name !== descriptor.name) throw new Error(`ICV factory mismatch: ${descriptor.id}`);
    if (Object.hasOwn(descriptor, "state")) {
      if (!stateful(icv)) throw new Error(`ICV cannot restore state: ${descriptor.id}`);
      icv.restoreState(copyJson(descriptor.state));
    }
    kernel.icvs.register(icv);
    await kernel.runtime.stop(icv.id);
  }
  return kernel;
}
