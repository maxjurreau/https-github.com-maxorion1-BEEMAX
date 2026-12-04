import type { ProvenanceEvent } from "../provenance/ProvenanceEvent.js";

export interface BemaxInferenceCompleted extends ProvenanceEvent {
  type: "bemax.inference.completed";
  source: "beemax-model";
  version: "1.0.0";
  payload: {
    model_version: string;
    checkpoint_sha256: string;
    latency_ms: number;
    prompt_tokens: number;
    completion_tokens: number;
  };
}

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const identifier = (value: unknown) =>
  typeof value === "string" && /^[A-Za-z0-9_][A-Za-z0-9_.:@/-]{0,119}$/.test(value);
const metric = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** Accept metadata only; arbitrary adapter fields must not enter the durable observation. */
export function isBemaxInferenceCompleted(value: unknown): value is BemaxInferenceCompleted {
  if (!record(value) || Object.keys(value).length !== 8 || value.type !== "bemax.inference.completed" ||
      value.source !== "beemax-model" || value.version !== "1.0.0" ||
      !identifier(value.id) || !identifier(value.entityId) || !metric(value.timestamp) ||
      !Array.isArray(value.dependencies) || value.dependencies.length > 100 ||
      !value.dependencies.every(identifier) || new Set(value.dependencies).size !== value.dependencies.length ||
      !record(value.payload) || Object.keys(value.payload).length !== 5) return false;
  const p = value.payload;
  return identifier(p.model_version) && typeof p.checkpoint_sha256 === "string" &&
    /^[a-f0-9]{64}$/.test(p.checkpoint_sha256) &&
    metric(p.latency_ms) && metric(p.prompt_tokens) && metric(p.completion_tokens);
}
