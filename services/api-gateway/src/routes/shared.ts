import { Hono } from "hono";
import type { GatewayServices } from "../services/contracts.js";

export type GatewayEnv = { Bindings: { services: GatewayServices } };
export const newRouter = () => new Hono<GatewayEnv>();

/** No stateful service has been bound to this Worker yet. */
export const unavailable = (capability: string) => ({
  error: `${capability} service is not configured`,
  status: "UNCONFIGURED",
});

export class GatewayError extends Error {
  constructor(readonly status: 400 | 404 | 409 | 413, message: string) {
    super(message);
  }
}

export async function readObject(request: Request): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  if (!reader) throw new GatewayError(400, "A JSON body is required");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > 65536) {
      await reader.cancel();
      throw new GatewayError(413, "Body too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new GatewayError(400, "Invalid JSON body"); }
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new GatewayError(400, "Expected a JSON object");
  return body as Record<string, unknown>;
}

export async function readEnvelope(request: Request, fields: readonly string[]): Promise<Record<string, unknown>> {
  const record = await readObject(request);
  if (fields.some((key) => typeof record[key] !== "string" || !(record[key] as string).trim() || (record[key] as string).length > 120) ||
      typeof record.timestamp !== "number" || !Number.isFinite(record.timestamp) || !Object.hasOwn(record, "payload"))
    throw new GatewayError(400, "Invalid message or event envelope");
  return record;
}
