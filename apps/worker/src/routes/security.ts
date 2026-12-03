import type { Env } from "../types.js";
import { staffIdentity } from "../access.js";
import { getSecuritySummary } from "../security-audit.js";
import { readObject } from "../customer-auth.js";

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const encoder = new TextEncoder();
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function decode(value: string) {
  if (!/^[\w-]+$/.test(value)) throw new Error("Invalid cursor");
  const bytes = Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  if (encode(bytes) !== value) throw new Error("Invalid cursor");
  return bytes;
}
async function key(secret?: string) {
  if (!secret || encoder.encode(secret).length < 32) throw new Error("Cursor signing is not configured");
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
interface AuditCursor { timestamp: string; id: string; filters: string }
async function signedCursor(value: AuditCursor, secret?: string) {
  const payload = encode(encoder.encode(JSON.stringify(value)));
  return `${payload}.${encode(new Uint8Array(await crypto.subtle.sign("HMAC", await key(secret), encoder.encode(payload))))}`;
}
async function readCursor(value: string, filters: string, secret?: string): Promise<AuditCursor> {
  const signingKey = await key(secret);
  try {
    if (value.length > 2048) throw new Error();
    const [payload, sig, extra] = value.split(".");
    if (!payload || !sig || extra || !await crypto.subtle.verify("HMAC", signingKey, decode(sig), encoder.encode(payload))) throw new Error();
    const cursor = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(decode(payload))) as AuditCursor;
    if (typeof cursor.timestamp !== "string" || !Number.isFinite(Date.parse(cursor.timestamp)) || Date.parse(cursor.timestamp) > Date.now() ||
      typeof cursor.id !== "string" || !/^[\w-]{1,120}$/.test(cursor.id) || cursor.filters !== filters) throw new Error();
    return cursor;
  } catch { throw new Error("Invalid cursor"); }
}
interface AuditRow { id: string; type: string; actor: string | null; role: string | null; resource: string | null; details: string | null; createdAt: string }
function filtersFor(params: URLSearchParams) {
  const names = ["type", "actor", "role", "resource", "startDate", "endDate"] as const;
  const filters: Record<string, string> = {};
  for (const name of names) {
    if (params.getAll(name).length > 1) throw new Error("Invalid filter");
    const value = params.get(name);
    if (value !== null) {
      if (!value || value.length > 120) throw new Error("Invalid filter");
      if ((name === "startDate" || name === "endDate") && !Number.isFinite(Date.parse(value))) throw new Error("Invalid filter");
      filters[name] = name === "startDate" || name === "endDate" ? new Date(value).toISOString() : value;
    }
  }
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) throw new Error("Invalid filter");
  return filters;
}
async function queryAudit(env: Env, params: URLSearchParams, exporting: boolean) {
  const supported = new Set(["type", "eventType", "actor", "role", "resource", "startDate", "endDate", "limit", "cursor", "format"]);
  for (const name of params.keys()) if (!supported.has(name)) throw new Error("Invalid filter");
  if (params.has("eventType") && params.has("type")) throw new Error("Invalid filter");
  const normalized = new URLSearchParams(params);
  if (params.has("eventType")) { if (params.getAll("eventType").length > 1) throw new Error("Invalid filter"); normalized.set("type", params.get("eventType")!); }
  const filters = filtersFor(normalized);
  const filterKey = JSON.stringify(filters);
  const rawLimit = params.get("limit");
  if (params.getAll("limit").length > 1 || params.getAll("cursor").length > 1 || (rawLimit !== null && !/^\d{1,5}$/.test(rawLimit))) throw new Error("Invalid filter");
  const limit = exporting ? 1000 : rawLimit === null ? 25 : Math.min(Number(rawLimit), 100);
  if (limit < 1) throw new Error("Invalid filter");
  const cursorValue = params.get("cursor");
  if (exporting && cursorValue !== null) throw new Error("Invalid filter");
  const cursor = cursorValue !== null ? await readCursor(cursorValue, filterKey, env.WORKFLOW_CURSOR_SIGNING_KEY) : undefined;
  const fields: Record<string, string> = { type: "event_type", actor: "actor", role: "role", resource: "resource" };
  const where: string[] = [], values: (string | number)[] = [];
  for (const [name, value] of Object.entries(filters)) {
    if (fields[name]) { where.push(`${fields[name]}=?`); values.push(value); }
    else { where.push(`created_at ${name === "startDate" ? ">=" : "<="} ?`); values.push(value); }
  }
  if (cursor) { where.push("(created_at<? OR (created_at=? AND id<?))"); values.push(cursor.timestamp, cursor.timestamp, cursor.id); }
  const rows = await env.DB.prepare(`SELECT id,event_type AS type,actor,role,resource,details,created_at AS createdAt FROM security_audit${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC,id DESC LIMIT ?`).bind(...values, limit + 1).all<AuditRow>();
  const hasMore = rows.results.length > limit;
  if (exporting && hasMore) throw new Error("Export exceeds 1000 events; narrow the filters");
  const items = rows.results.slice(0, limit), last = items.at(-1);
  return { items, hasMore, nextCursor: hasMore && last && !exporting ? await signedCursor({ timestamp: last.createdAt, id: last.id, filters: filterKey }, env.WORKFLOW_CURSOR_SIGNING_KEY) : null };
}
function csvCell(value: string | null) {
  let cell = value ?? "";
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}
export async function securityApi(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url), path = url.pathname;
  if (!/^\/api\/security(?:\/|$)/.test(path)) return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return json({ error: "Staff sign-in required" }, 401);
  if (identity.role !== "Governor") return json({ error: "Governor permission required" }, 403);
  try {
    const alertDetail = path.match(/^\/api\/security\/alerts\/([\w-]{1,120})$/);
    if (request.method === "GET" && alertDetail) {
      const alert = await env.DB.prepare(`SELECT id,category,severity,status,count,event_count AS eventCount,threshold,
        assigned_to AS assignedTo,assigned_by AS assignedBy,assigned_at AS assignedAt,notes,first_seen AS firstSeen,
        last_seen AS lastSeen,created_at AS createdAt,acknowledged_at AS acknowledgedAt,resolved_at AS resolvedAt,archived_at AS archivedAt
        FROM security_alerts WHERE id=?`).bind(alertDetail[1]).first();
      return alert ? json(alert) : json({ error: "Alert not found" }, 404);
    }
    if (request.method === "GET" && path === "/api/security/escalations") {
      const rows = await env.DB.prepare("SELECT id,alert_id AS alertId,severity,escalated_to_role AS escalatedToRole,policy_id AS policyId,reason,created_at AS createdAt FROM security_escalations ORDER BY created_at DESC,id DESC LIMIT 100").all();
      return json({ items: rows.results });
    }
    if (request.method === "GET" && (path === "/api/security/alerts" || path === "/api/security/metrics")) {
      const summary = await getSecuritySummary(env);
      return json(path.endsWith("/alerts") ? { items: summary.alerts } : summary);
    }
    if (request.method === "GET" && (path === "/api/security/audit" || path === "/api/security/export")) {
      const exporting = path.endsWith("/export");
      const format = url.searchParams.get("format") ?? "json";
      if (exporting && !["json", "csv"].includes(format)) return json({ error: "Invalid export format" }, 400);
      const result = await queryAudit(env, url.searchParams, exporting);
      if (!exporting || format === "json") return json(result);
      const columns = ["createdAt", "type", "actor", "role", "resource", "details"] as const;
      const csv = ["timestamp,event_type,actor,role,resource,details", ...result.items.map((row) => columns.map((column) => csvCell(row[column])).join(","))].join("\r\n");
      return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=security-audit.csv", "Cache-Control": "no-store" } });
    }
    const action = path.match(/^\/api\/security\/alerts\/([\w-]{1,120})\/(acknowledge|assign|investigate|resolve|archive)$/);
    if (request.method === "POST" && action) {
      const id = action[1]!, operation = action[2]!;
      let body: Record<string, unknown> = {};
      if (request.headers.get("Content-Type")?.includes("application/json")) {
        try { body = await readObject(request); } catch { return json({ error: "Invalid request" }, 400); }
      }
      if (body.notes !== undefined && (typeof body.notes !== "string" || body.notes.length > 1000)) return json({ error: "Invalid notes" }, 400);
      if (operation === "resolve" && (typeof body.resolutionNotes !== "string" || !body.resolutionNotes.trim() || body.resolutionNotes.length > 5000)) return json({ error: "Resolution notes are required (maximum 5000 characters)" }, 400);
      if (body.assignedTo !== undefined && operation !== "assign" && operation !== "acknowledge") return json({ error: "Invalid assignee" }, 400);
      if (operation === "assign" || body.assignedTo !== undefined) {
        if (typeof body.assignedTo !== "string" || !/^[\w-]{1,120}$/.test(body.assignedTo)) return json({ error: "Invalid assignee" }, 400);
        let staff: unknown;
        try { staff = JSON.parse(env.STAFF_CREDENTIALS ?? "[]"); } catch { staff = []; }
        const validAssignee = body.assignedTo === "governor" || (Array.isArray(staff) && staff.some((item) => item && item.id === body.assignedTo));
        if (!validAssignee) return json({ error: "Assignee is not configured staff" }, 400);
      }
      const now = new Date().toISOString();
      let row;
      if (operation === "assign") {
        row = await env.DB.prepare(`UPDATE security_alerts SET assigned_to=?,assigned_by=?,assigned_at=?,notes=?,updated_by=?,updated_at=?
          WHERE id=? AND status IN ('acknowledged','investigating') RETURNING status`).bind(body.assignedTo, identity.id, now, body.notes ?? null, identity.id, now, id).first();
      } else {
        const transitions: Record<string, [string, string]> = { acknowledge: ["open", "acknowledged"], investigate: ["acknowledged", "investigating"], resolve: ["investigating", "resolved"], archive: ["resolved", "archived"] };
        const [previous, next] = transitions[operation]!;
        row = await env.DB.prepare(`UPDATE security_alerts SET status=?,notes=?,updated_by=?,updated_at=?,resolved_at=CASE WHEN ?='resolved' THEN ? ELSE resolved_at END,
          acknowledged_at=CASE WHEN ?='acknowledged' THEN ? ELSE acknowledged_at END,archived_at=CASE WHEN ?='archived' THEN ? ELSE archived_at END,
          assigned_to=COALESCE(?,assigned_to),assigned_by=CASE WHEN ? IS NOT NULL THEN ? ELSE assigned_by END,assigned_at=CASE WHEN ? IS NOT NULL THEN ? ELSE assigned_at END
          WHERE id=? AND status=? RETURNING status`).bind(next, operation === "resolve" ? body.resolutionNotes : body.notes ?? null, identity.id, now, next, now, next, now, next, now,
            body.assignedTo ?? null, body.assignedTo ?? null, identity.id, body.assignedTo ?? null, now, id, previous).first();
      }
      if (row) return json({ success: true, ...row });
      const exists = await env.DB.prepare("SELECT id FROM security_alerts WHERE id=?").bind(id).first();
      return exists ? json({ error: "Alert action not allowed in current state" }, 409) : json({ error: "Alert not found" }, 404);
    }
    if (action || alertDetail || ["/api/security/alerts", "/api/security/metrics", "/api/security/audit", "/api/security/export", "/api/security/escalations"].includes(path)) return json({ error: "Method not allowed" }, 405);
    return json({ error: "Security route not found" }, 404);
  } catch (cause) {
    if (cause instanceof Error && ["Invalid cursor", "Invalid filter", "Export exceeds 1000 events; narrow the filters"].includes(cause.message)) return json({ error: cause.message }, 400);
    if (cause instanceof Error && cause.message === "Cursor signing is not configured") return json({ error: cause.message }, 503);
    return json({ error: "Security data is unavailable" }, 503);
  }
}
