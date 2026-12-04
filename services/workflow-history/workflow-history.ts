import { mapEvent, mapState, type EventRow, type StateRow } from "./workflow-history.mapper.js";
import type { PagedWorkflowHistory, WorkflowHistoryQuery, WorkflowHistoryRecord } from "./workflow-history.types.js";
import { workflowTransitions } from "../../runtime/workflow-engine/state-machine.js";

type CursorScope = "list" | "assignments" | "icvs";
interface Cursor { createdAt: string; id: string; status: string | null; module: string | null; scope?: CursorScope }
const keyPattern = /^[A-Za-z0-9_-]{1,120}$/;
const encoder = new TextEncoder();
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function unbase64url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid cursor");
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(raw, (char) => char.charCodeAt(0));
  if (base64url(bytes) !== value) throw new Error("Invalid cursor");
  return bytes;
}
async function signingKey(secret?: string): Promise<CryptoKey> {
  if (!secret || encoder.encode(secret).length < 32) throw new Error("Cursor signing is not configured");
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function writeCursor(cursor: Cursor, secret?: string): Promise<string> {
  const payload = base64url(encoder.encode(JSON.stringify(cursor)));
  const sig = await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload));
  return `${payload}.${base64url(new Uint8Array(sig))}`;
}
async function readCursor(value: string, query: WorkflowHistoryQuery, secret?: string, scope: "history" | CursorScope = "history"): Promise<Cursor> {
  const key = await signingKey(secret);
  try {
    if (value.length > 2048) throw new Error();
    const parts = value.split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1] || !(await crypto.subtle.verify("HMAC", key, unbase64url(parts[1]), encoder.encode(parts[0])))) throw new Error();
    const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(unbase64url(parts[0]))) as Cursor;
    if (!parsed || typeof parsed.createdAt !== "string" || !Number.isFinite(Date.parse(parsed.createdAt)) || Date.parse(parsed.createdAt) > Date.now() ||
        typeof parsed.id !== "string" || !keyPattern.test(parsed.id) || parsed.status !== (query.status ?? null) || parsed.module !== (query.module ?? null) ||
        parsed.scope !== (scope === "history" ? undefined : scope)) throw new Error();
    return parsed;
  } catch { throw new Error("Invalid cursor"); }
}
export async function readScopedCursor(value: string, scope: "assignments" | "icvs", filter: string | undefined, secret?: string) {
  return readCursor(value, { module: filter }, secret, scope);
}
export async function writeScopedCursor(createdAt: string, id: string, scope: "assignments" | "icvs", filter: string | undefined, secret?: string) {
  return writeCursor({ createdAt, id, status: null, module: filter ?? null, scope }, secret);
}
export async function listWorkflows(db: D1Database, limit: number, cursor: string | undefined, secret?: string) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || cursor === "") throw new Error("Invalid workflow query");
  const position = cursor ? await readCursor(cursor, {}, secret, "list") : undefined;
  const rows = position
    ? (await db.prepare("SELECT workflow_id,status,revision,payload,created_at FROM workflows WHERE created_at < ? OR (created_at = ? AND workflow_id < ?) ORDER BY created_at DESC,workflow_id DESC LIMIT ?")
      .bind(position.createdAt, position.createdAt, position.id, limit + 1).all<StateRow & { created_at: string }>()).results
    : (await db.prepare("SELECT workflow_id,status,revision,payload,created_at FROM workflows ORDER BY created_at DESC,workflow_id DESC LIMIT ?")
      .bind(limit + 1).all<StateRow & { created_at: string }>()).results;
  const hasMore = rows.length > limit;
  const selected = rows.slice(0, limit);
  const last = selected.at(-1);
  return { items: selected.map((row) => mapState(row).workflow), hasMore,
    nextCursor: hasMore && last ? await writeCursor({ createdAt: last.created_at, id: last.workflow_id, status: null, module: null, scope: "list" }, secret) : null };
}
export async function listWorkflowHistory(db: D1Database, query: WorkflowHistoryQuery, secret?: string): Promise<PagedWorkflowHistory> {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 25;
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100 ||
      (query.cursor !== undefined && query.page !== undefined) || (query.cursor !== undefined && !query.cursor) || (query.status && !Object.hasOwn(workflowTransitions, query.status)) ||
      (query.module !== undefined && (!query.module.trim() || query.module.length > 120))) throw new Error("Invalid history query");
  const where = ["(w.status IN ('completed','archived','failed','cancelled') OR EXISTS (SELECT 1 FROM workflow_history h WHERE h.workflow_id=w.workflow_id AND h.new_status='failed'))"];
  const params: (string | number)[] = [];
  if (query.status) { where.push("w.status=?"); params.push(query.status); }
  if (query.module) { where.push("w.module_name=?"); params.push(query.module); }
  const predicate = where.join(" AND ");
  const count = await db.prepare(`SELECT COUNT(*) AS total FROM workflows w WHERE ${predicate}`).bind(...params).first<{ total: number }>();
  const cursor = query.cursor ? await readCursor(query.cursor, query, secret) : undefined;
  const pagePredicate = cursor ? `${predicate} AND (w.created_at < ? OR (w.created_at = ? AND w.workflow_id < ?))` : predicate;
  const pageParams = cursor ? [...params, cursor.createdAt, cursor.createdAt, cursor.id, pageSize + 1] : [...params, pageSize + 1, (page - 1) * pageSize];
  const sql = `SELECT w.workflow_id,w.status,w.revision,w.payload,w.created_at FROM workflows w WHERE ${pagePredicate} ORDER BY w.created_at DESC,w.workflow_id DESC LIMIT ?${cursor ? "" : " OFFSET ?"}`;
  const rows = (await db.prepare(sql).bind(...pageParams).all<StateRow & { created_at: string }>()).results;
  const hasMore = rows.length > pageSize;
  const selected = rows.slice(0, pageSize);
  const last = selected.at(-1);
  const total = count?.total ?? 0;
  return { items: selected.map((row) => mapState(row).workflow), page: cursor ? null : page, pageSize, total, hasMore,
    totalPages: Math.ceil(total / pageSize), nextCursor: hasMore && last && query.page === undefined ? await writeCursor({ createdAt: last.created_at, id: last.workflow_id, status: query.status ?? null, module: query.module ?? null }, secret) : null };
}

export async function getWorkflowEvents(db: D1Database, id: string): Promise<{ items: WorkflowHistoryRecord[]; hasMore: boolean }> {
  const rows = (await db.prepare(`SELECT id,workflow_id,correlation_id,workflow_name,module_name,previous_status,new_status,actor,metadata,created_at
    FROM workflow_history WHERE workflow_id=? ORDER BY rowid DESC LIMIT 501`).bind(id).all<EventRow>()).results;
  return { items: rows.slice(0, 500).map(mapEvent).reverse(), hasMore: rows.length > 500 };
}
