import { staffIdentity } from "../access.js";
import { readObject } from "../customer-auth.js";
import type { Env } from "../types.js";

type Status = "inactive" | "active" | "suspended" | "archived";
type Row = { id: string; name: string; role: string; domain: string; status: Status; supervisor: string | null;
  description: string | null; permissions: string; memory_scopes: string; tool_access: string;
  created_at: string; updated_at: string; updated_by: string };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const error = (code: string, message: string, status: number) => json({ code, error: message }, status);
const validId = (value: string) => /^[A-Za-z0-9_-]{1,120}$/.test(value);
const columns = "id,name,role,domain,status,supervisor,description,permissions,memory_scopes,tool_access,created_at,updated_at,updated_by";
const asRecord = (row: Row) => ({ id: row.id, name: row.name, role: row.role, domain: row.domain, status: row.status,
  supervisor: row.supervisor, description: row.description, permissions: JSON.parse(row.permissions),
  memoryScopes: JSON.parse(row.memory_scopes), toolAccess: JSON.parse(row.tool_access),
  createdAt: row.created_at, updatedAt: row.updated_at, updatedBy: row.updated_by });
const lookup = (env: Env, id: string) => env.DB.prepare(`SELECT ${columns} FROM icv_registry WHERE id=?`).bind(id).first<Row>();

/** Validates a bounded subset of administrative metadata. It does not grant capabilities. */
function fields(body: Record<string, unknown>, creation: boolean): Record<string, string | null> | null {
  const allowed = new Set(["id", "name", "role", "domain", "supervisor", "description", "permissions", "memoryScopes", "toolAccess"]);
  if (Object.keys(body).some((key) => !allowed.has(key) || (!creation && key === "id"))) return null;
  const output: Record<string, string | null> = {};
  for (const [key, column, max] of [["name", "name", 160], ["role", "role", 120], ["domain", "domain", 120]] as const) {
    const value = body[key];
    if (value === undefined && !creation) continue;
    if (typeof value !== "string" || !value.trim() || value.length > max) return null;
    output[column] = value.trim();
  }
  for (const [key, max] of [["supervisor", 120], ["description", 2000]] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (value !== null && (typeof value !== "string" || !value.trim() || value.length > max)) return null;
    output[key] = typeof value === "string" ? value.trim() : null;
  }
  for (const [key, column] of [["permissions", "permissions"], ["memoryScopes", "memory_scopes"], ["toolAccess", "tool_access"]] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (!Array.isArray(value) || value.length > 32 || value.some((v) => typeof v !== "string" || !v.trim() || v.length > 120)) return null;
    output[column] = JSON.stringify([...new Set(value.map((v: string) => v.trim()))]);
  }
  return output;
}

export async function icvRegistryApi(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  if (!/^\/api\/registry\/icvs(?:\/|$)/.test(url.pathname)) return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return error("AUTH_001", "Staff sign-in required", 401);
  if (identity.role !== "Governor") return error("AUTHZ_002", "Governor permission required", 403);
  const match = url.pathname.match(/^\/api\/registry\/icvs(?:\/([^/]+))?(?:\/(activate|suspend|archive))?$/);
  if (!match || (match[1] && !validId(match[1])) || (!match[1] && match[2])) return error("ICV_002", "ICV not found", 404);
  const id = match[1];
  const action = match[2] as "activate" | "suspend" | "archive" | undefined;
  try {
    if (!id && request.method === "GET") {
      const limitText = url.searchParams.get("limit");
      const cursor = url.searchParams.get("cursor");
      if (url.searchParams.getAll("limit").length > 1 || url.searchParams.getAll("cursor").length > 1 ||
          (limitText !== null && (!/^\d{1,3}$/.test(limitText) || Number(limitText) < 1 || Number(limitText) > 100)) ||
          (cursor !== null && !validId(cursor))) return error("VALIDATION_FAILED", "Invalid registry query", 400);
      const limit = limitText === null ? 25 : Number(limitText);
      const rows = await env.DB.prepare(`SELECT ${columns} FROM icv_registry WHERE id>? ORDER BY id LIMIT ?`).bind(cursor ?? "", limit + 1).all<Row>();
      const page = rows.results.slice(0, limit);
      const hasMore = rows.results.length > limit;
      return json({ items: page.map(asRecord), hasMore, nextCursor: hasMore ? page[page.length - 1]!.id : null });
    }
    if (!id && request.method === "POST") {
      let body: Record<string, unknown>;
      try { body = await readObject(request); } catch { return error("VALIDATION_FAILED", "Invalid request", 400); }
      const values = fields(body, true);
      const newId = body.id === undefined ? crypto.randomUUID() : body.id;
      if (!values || typeof newId !== "string" || !validId(newId)) return error("VALIDATION_FAILED", "Invalid registration", 400);
      const now = new Date().toISOString();
      const result = await env.DB.prepare(`INSERT OR IGNORE INTO icv_registry(id,name,role,domain,status,supervisor,description,permissions,memory_scopes,tool_access,created_at,updated_at,updated_by)
        VALUES(?,?,?,?, 'inactive',?,?,?,?,?,?,?,?)`).bind(newId, values.name, values.role, values.domain, values.supervisor ?? null,
        values.description ?? null, values.permissions ?? "[]", values.memory_scopes ?? "[]", values.tool_access ?? "[]", now, now, identity.id).run();
      if (!result.meta.changes) return error("ICV_004", "ICV already exists", 409);
      return json(asRecord((await lookup(env, newId))!), 201);
    }
    if (id && !action && request.method === "GET") {
      const row = await lookup(env, id);
      return row ? json(asRecord(row)) : error("ICV_002", "ICV not found", 404);
    }
    if (id && !action && request.method === "PATCH") {
      let body: Record<string, unknown>;
      try { body = await readObject(request); } catch { return error("VALIDATION_FAILED", "Invalid request", 400); }
      const values = fields(body, false);
      if (!values || !Object.keys(values).length) return error("VALIDATION_FAILED", "Invalid registration update", 400);
      const row = await lookup(env, id);
      if (!row) return error("ICV_002", "ICV not found", 404);
      if (row.status === "archived") return error("ICV_003", "ICV is archived", 409);
      if (row.status === "active" && values.supervisor === null) return error("ICV_005", "An active ICV requires a supervisor", 409);
      const keys = Object.keys(values);
      const result = await env.DB.prepare(`UPDATE icv_registry SET ${keys.map((key) => `${key}=?`).join(",")},updated_at=?,updated_by=? WHERE id=? AND status=?`)
        .bind(...keys.map((key) => values[key]), new Date().toISOString(), identity.id, id, row.status).run();
      if (!result.meta.changes) return error("ICV_004", "ICV changed concurrently", 409);
      return json(asRecord((await lookup(env, id))!));
    }
    if (id && action && request.method === "POST") {
      const row = await lookup(env, id);
      if (!row) return error("ICV_002", "ICV not found", 404);
      if (row.status === "archived") return error("ICV_003", "ICV is archived", 409);
      const next: Status = action === "activate" ? "active" : action === "suspend" ? "suspended" : "archived";
      const allowed = action === "activate" ? ["inactive", "suspended"] : action === "suspend" ? ["active"] : ["active", "suspended"];
      if (!allowed.includes(row.status)) return error("ICV_004", "Invalid ICV transition", 409);
      if (next === "active" && !row.supervisor) return error("ICV_005", "An active ICV requires a supervisor", 409);
      const result = await env.DB.prepare("UPDATE icv_registry SET status=?,updated_at=?,updated_by=?,notes=NULL WHERE id=? AND status=? AND (? != 'active' OR (supervisor IS NOT NULL AND length(trim(supervisor)) > 0))")
        .bind(next, new Date().toISOString(), identity.id, id, row.status, next).run();
      if (!result.meta.changes) return error("ICV_004", "ICV changed concurrently", 409);
      return json(asRecord((await lookup(env, id))!));
    }
    return json({ error: "Method not allowed" }, 405);
  } catch { return json({ error: "ICV registry is unavailable" }, 503); }
}
