import moduleIndex from "../../../../registries/modules/index.json";
import sportsModule from "../../../../registries/modules/max-sport.json";
import icvIndex from "../../../../registries/icvs/index.json";
import researchIcv from "../../../../registries/icvs/research-icv.json";
import reportWorkflow from "../../../../registries/workflows/report-generation.json";
import topology from "../../../../registries/topology/topology.json";
import { validateTopology } from "../../../../runtime/topology/validate.js";
import { readObject } from "../customer-auth.js";
import type { StaffIdentity } from "../access.js";

/** Declarations are not runtime registrations or permission grants. */
export function declaredRegistries() {
  validateTopology(topology);
  return {
    modules: moduleIndex.modules.map((id) => id === sportsModule.id ? sportsModule : { id, status: "not-described", health: { status: "unknown" } }),
    icvs: icvIndex.icvs.map((id) => id === researchIcv.id ? researchIcv : { id, status: "not-described" }),
    workflows: [reportWorkflow],
    topology,
  };
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isoTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
function error(requestId: string, status: number, code: string, message: string) {
  return Response.json({ requestId, timestamp: new Date().toISOString(), error: { code, message } }, { status });
}

/** Classifies a bounded request. It cannot start workflows or authorise actions. */
export async function routeEcosystemRequest(request: Request, identity: StaffIdentity): Promise<Response> {
  let body: Record<string, unknown>;
  const generatedId = crypto.randomUUID();
  try { body = await readObject(request); }
  catch { return error(generatedId, 400, "VALIDATION_FAILED", "Expected a JSON object of at most 16 KiB"); }
  if (body.request_id !== undefined && (typeof body.request_id !== "string" || !uuid.test(body.request_id)))
    return error(generatedId, 400, "VALIDATION_FAILED", "request_id must be a UUID");
  const requestId = typeof body.request_id === "string" ? body.request_id : generatedId;
  if (body.user_id !== undefined && body.user_id !== identity.id)
    return error(requestId, 403, "FORBIDDEN", "user_id does not match the authenticated identity");
  if (typeof body.message !== "string" || !body.message.trim() || body.message.length > 4000 ||
      (body.timestamp !== undefined && (typeof body.timestamp !== "string" || !isoTimestamp.test(body.timestamp) || !Number.isFinite(Date.parse(body.timestamp)))) ||
      (body.context !== undefined && (!body.context || typeof body.context !== "object" || Array.isArray(body.context))))
    return error(requestId, 400, "VALIDATION_FAILED", "Invalid message, timestamp or context");
  if (body.context) {
    const context = body.context as Record<string, unknown>;
    if (["active_module", "active_icv", "conversation_id"].some((key) => context[key] !== undefined && (typeof context[key] !== "string" || (context[key] as string).length > 200)))
      return error(requestId, 400, "VALIDATION_FAILED", "Invalid routing context");
  }
  // Context is informational only; it never grants access or changes the route.
  const message = body.message.trim();
  const matched = /\b(?:sports?|max[ -]sport)\b/i.test(message) && /\bscouting\b/i.test(message) && /\breport\b/i.test(message) && /\b(?:build|create|make|prepare|generate)\b/i.test(message);
  const data = matched ? {
    intent: { name: "create_report", confidence: null, domain: sportsModule.id, action: "scouting_report" },
    routing: { target_module: sportsModule.id, target_icv: reportWorkflow.sequence, workflow: reportWorkflow.id },
    response: { status: "proposed", correlation_id: requestId, execution_path: [] },
  } : {
    intent: null, routing: null,
    response: { status: "unrecognised", correlation_id: requestId, execution_path: [] },
  };
  return Response.json({ requestId, timestamp: new Date().toISOString(), data });
}
