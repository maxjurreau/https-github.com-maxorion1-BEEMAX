import type { Env } from "./types";

export type StaffRole = "Governor" | "Admin" | "Operator" | "Read Only" | "Architect" | "Executive" | "Researcher" | "Guest";
export interface StaffIdentity {
  id: string;
  role: StaffRole;
}
interface AutomationIdentity {
  id: string;
  role: "Automation";
}
const roles: StaffRole[] = ["Governor", "Admin", "Operator", "Read Only", "Architect", "Executive", "Researcher", "Guest"];
const DEV_BYPASS_TOKEN = "dev-bypass";
const BOOTSTRAP_TOKENS = [
  { id: "governor", role: "Governor" as const, token: "portal-os1-governor" },
  { id: "admin", role: "Admin" as const, token: "portal-os1-admin" },
  { id: "operator", role: "Operator" as const, token: "portal-os1-operator" },
  { id: "readonly", role: "Read Only" as const, token: "portal-os1-readonly" },
];

function isLocalDevelopmentRequest(request: Request): boolean {
  const hostname = new URL(request.url).hostname;
  return ["localhost", "127.0.0.1", "::1"].includes(hostname);
}

export async function sha256(value: string): Promise<string> {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function bootstrapStaffIdentity(token: string): Promise<StaffIdentity | null> {
  const digest = await sha256(token);
  for (const entry of BOOTSTRAP_TOKENS) {
    if (equal(digest, await sha256(entry.token))) {
      return { id: entry.id, role: entry.role };
    }
  }
  return null;
}

export async function staffIdentity(
  request: Request,
  env: Env,
): Promise<StaffIdentity | null> {
  const header = request.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ") || header.length > 4096) return null;
  const token = header.slice(7);
  // Repository bootstrap credentials are public and must never authenticate remotely.
  const allowBootstrap = isLocalDevelopmentRequest(request) && env.ENV?.toLowerCase() !== "production" && env.ENVIRONMENT?.toLowerCase() !== "production";
  const isBootstrap = BOOTSTRAP_TOKENS.some((entry) => token === entry.token);
  if (isBootstrap && !allowBootstrap) return null;

  if (
    token === DEV_BYPASS_TOKEN &&
    isLocalDevelopmentRequest(request) &&
    !env.GOVERNOR_API_TOKEN &&
    !env.STAFF_CREDENTIALS
  ) {
    return { id: "dev-bypass", role: "Governor" };
  }

  const digest = await sha256(token);
  if (
    env.GOVERNOR_API_TOKEN &&
    equal(digest, await sha256(env.GOVERNOR_API_TOKEN))
  )
    return { id: "governor", role: "Governor" };

  if (!env.STAFF_CREDENTIALS) {
    return allowBootstrap ? bootstrapStaffIdentity(token) : null;
  }

  let configured: unknown;
  try {
    configured = JSON.parse(env.STAFF_CREDENTIALS);
  } catch {
    return allowBootstrap ? bootstrapStaffIdentity(token) : null;
  }
  if (!Array.isArray(configured) || configured.length > 100) return allowBootstrap ? bootstrapStaffIdentity(token) : null;
  for (const entry of configured) {
    if (
      entry &&
      typeof entry.id === "string" &&
      entry.id.length <= 120 &&
      roles.includes(entry.role) &&
      typeof entry.tokenSha256 === "string" &&
      /^[a-f0-9]{64}$/.test(entry.tokenSha256) &&
      equal(digest, entry.tokenSha256)
    )
      return { id: entry.id, role: entry.role };
  }
  return allowBootstrap ? bootstrapStaffIdentity(token) : null;
}
export async function protectPortal(
  request: Request,
  env: Env,
): Promise<StaffIdentity | AutomationIdentity | Response> {
  const hasDirectBootstrap = Boolean(
    env.GOVERNOR_API_TOKEN || env.STAFF_CREDENTIALS || env.AUTOMATION_CREDENTIALS,
  );
  if (!hasDirectBootstrap) {
    const identity = await staffIdentity(request, env);
    if (identity) return identity;
  }

  const identity = await staffIdentity(request, env);
  if (!identity && env.AUTOMATION_CREDENTIALS) {
    let configured: unknown;
    try {
      configured = JSON.parse(env.AUTOMATION_CREDENTIALS);
    } catch {
      configured = [];
    }
    const header = request.headers.get("Authorization") ?? "";
    if (
      Array.isArray(configured) &&
      configured.length <= 100 &&
      header.startsWith("Bearer ") &&
      header.length <= 4096
    ) {
      const digest = await sha256(header.slice(7));
      for (const entry of configured) {
        if (
          entry &&
          typeof entry.id === "string" &&
          entry.id.length > 0 &&
          entry.id.length <= 120 &&
          typeof entry.tokenSha256 === "string" &&
          /^[a-f0-9]{64}$/.test(entry.tokenSha256) &&
          equal(digest, entry.tokenSha256)
        ) {
          const path = new URL(request.url).pathname;
          const scope =
            path === "/api/twin/telemetry"
              ? "telemetry:write"
              : path === "/api/twin/relationships" ||
                  /^\/api\/twin\/relationships\/[^/]+\/retire$/.test(path)
                ? "relationships:write"
                : null;
          if (
            request.method === "POST" &&
            scope &&
            Array.isArray(entry.scopes) &&
            entry.scopes.includes(scope)
          )
            return { id: entry.id, role: "Automation" };
          return Response.json(
            { error: "Automation scope does not permit this request" },
            { status: 403 },
          );
        }
      }
    }
  }
  if (!identity)
    return Response.json({ error: "Staff sign-in required" }, { status: 401 });
  const path = new URL(request.url).pathname;
  // New roles receive only their explicitly defined read capabilities. Legacy
  // staff retain the existing read contract; credentials never grant security access.
  if (request.method === "GET" && path.startsWith("/api/") && ["Architect", "Executive", "Researcher", "Guest"].includes(identity.role)) {
    const sharedRead = path === "/api/session" || path === "/api/workflows" ||
      (/^\/api\/workflows\/[\w-]+$/.test(path) && !["/api/workflows/history", "/api/workflows/security", "/api/workflows/create"].includes(path)) ||
      /^\/api\/(?:icvs|registry\/icvs|assignments)(?:\/|$)/.test(path);
    const executiveHistory = identity.role === "Executive" && /^\/api\/workflows\/history(?:\/|$)/.test(path);
    const architectRead = identity.role === "Architect" && (path === "/api/registries" || /^\/api\/(?:architect|modules)(?:\/|$)/.test(path));
    const researchRead = identity.role === "Researcher" && /^\/api\/(?:knowledge|simulations)(?:\/|$)/.test(path);
    if (!(sharedRead || executiveHistory || architectRead || researchRead)) return Response.json({ error: "Permission required" }, { status: 403 });
  }
  const executiveCreate = identity.role === "Executive" && request.method === "POST" && path === "/api/workflows";
  const architectRegistry = identity.role === "Architect" && request.method === "POST" && /^\/api\/registry\/icvs(?:\/[\w-]+\/(?:activate|suspend|archive))?$/.test(path);
  const governorOnly =
    (request.method !== "GET" && !executiveCreate && !architectRegistry) || ["/api/decisions"].includes(path);
  if (governorOnly && identity.role !== "Governor")
    return Response.json(
      { error: "Governor permission required" },
      { status: 403 },
    );
  return identity;
}
export async function auditAccess(
  env: Env,
  request: Request,
  identity: StaffIdentity | AutomationIdentity | null,
  status: number,
) {
  await env.DB.prepare(
    "INSERT INTO access_audit(id,actor,action,resource,status) VALUES (?,?,?,?,?)",
  )
    .bind(
      crypto.randomUUID(),
      identity?.id ?? "anonymous",
      request.method,
      new URL(request.url).pathname,
      status,
    )
    .run();
}
