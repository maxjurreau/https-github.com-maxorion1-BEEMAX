import type { Env } from "../types.js";
import { staffIdentity } from "../access.js";
import { readObject } from "../customer-auth.js";
import { inferWorkersAI } from "../bemax/providers/workers-ai-inference.js";
import { FREE_TIER_BUDGET } from "../bemax/providers/workers-ai-budget.js";
import { readScopedCursor, writeScopedCursor } from "../../../../services/workflow-history/workflow-history.js";

const json = (body: unknown, status = 200) => {
  if (status >= 400 && body && typeof body === "object" && "error" in body) {
    const message = (body as { error: string }).error;
    const code = status === 503 && message === "Research executor unavailable" ? "WF_010" : ({ 400: "VALIDATION_001", 401: "AUTH_001", 403: "AUTHZ_003", 404: "RESOURCE_001", 409: "CONFLICT_001" } as Record<number, string>)[status] ?? "SYS_001";
    return Response.json({ ...body, code, message, correlationId: crypto.randomUUID() }, { status, headers: { "Cache-Control": "no-store" } });
  }
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
};
const validId = (value: unknown): value is string => typeof value === "string" && /^[\w-]{1,120}$/.test(value);
const constraintFailure = (cause: unknown) => cause instanceof Error && /constraint failed|invalid ICV|ICV or workflow is not ready/i.test(cause.message);
interface IcvRow { id: string; name: string; role: string; domain: string; status: string; supervisor: string | null; description: string | null; createdAt: string; updatedAt: string; permissions: string; memoryScopes: string; toolAccess: string; capabilities: string }
const mapIcv = (row: IcvRow) => ({ ...row, permissions: JSON.parse(row.permissions), memoryScopes: JSON.parse(row.memoryScopes), toolAccess: JSON.parse(row.toolAccess), capabilities: JSON.parse(row.capabilities) });
const icvFields = `SELECT i.id,i.name,i.role,i.domain,i.status,i.supervisor,i.description,i.created_at AS createdAt,i.updated_at AS updatedAt,
  i.permissions,i.memory_scopes AS memoryScopes,i.tool_access AS toolAccess,
  (SELECT json_group_array(c.capability) FROM icv_capabilities c WHERE c.icv_id=i.id) AS capabilities FROM icv_registry i`;
function pageParams(url: URL) {
  if (["limit", "cursor", "workflowId"].some((key) => url.searchParams.getAll(key).length > 1)) throw new Error("Invalid query");
  const raw = url.searchParams.get("limit");
  if (raw !== null && (!/^\d{1,5}$/.test(raw) || Number(raw) < 1)) throw new Error("Invalid query");
  const cursor = url.searchParams.get("cursor");
  if (cursor === "") throw new Error("Invalid cursor");
  return { limit: raw === null ? 25 : Math.min(Number(raw), 100), cursor };
}
const guard = (env: Env, expression: string, ...values: string[]) => [
  env.DB.prepare("DELETE FROM supervised_transition_guard"),
  env.DB.prepare(`INSERT INTO supervised_transition_guard(ok) SELECT CASE WHEN ${expression} THEN 1 ELSE 0 END`).bind(...values),
  env.DB.prepare("DELETE FROM supervised_transition_guard"),
];

/** Explicitly supervised, single-ICV research. Declarations alone never execute. */
export async function supervisedApi(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  const registry = /^\/api\/registry\/icvs(?:\/([\w-]{1,120})(?:\/(activate|suspend|archive))?)?$/.exec(path);
  const assignments = /^\/api\/assignments(?:\/([\w-]{1,120})(?:\/(execute|result))?)?$/.exec(path);
  const workflow = /^\/api\/workflows\/([\w-]{1,120})\/(resolve|complete)$/.exec(path);
  // The existing history route takes precedence over the new action syntax.
  if (workflow?.[1] === "history") return null;
  if (!registry && !assignments && !workflow) return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return json({ error: "Staff sign-in required" }, 401);
  const governor = identity.role === "Governor";
  const registryAdmin = governor || identity.role === "Architect";
  if (request.method !== "GET" && !(registry ? registryAdmin : governor)) return json({ error: "Permission required" }, 403);
  const body = async () => { try { return await readObject(request); } catch { return null; } };
  try {
    if (registry) {
      const [, id, action] = registry;
      if (request.method === "GET" && !action) {
        if (id) {
          const row = await env.DB.prepare(`${icvFields} WHERE i.id=?`).bind(id).first<IcvRow>();
          return row ? json(mapIcv(row)) : json({ error: "ICV not found" }, 404);
        }
        const params = pageParams(new URL(request.url));
        const position = params.cursor ? await readScopedCursor(params.cursor, "icvs", undefined, env.WORKFLOW_CURSOR_SIGNING_KEY) : undefined;
        const where = position ? " WHERE i.created_at<? OR (i.created_at=? AND i.id<?)" : "";
        const values = position ? [position.createdAt, position.createdAt, position.id, params.limit + 1] : [params.limit + 1];
        const rows = (await env.DB.prepare(`${icvFields}${where} ORDER BY i.created_at DESC,i.id DESC LIMIT ?`).bind(...values).all<IcvRow>()).results;
        const items = rows.slice(0, params.limit), last = items.at(-1), hasMore = rows.length > params.limit;
        return json({ items: items.map(mapIcv), hasMore, nextCursor: hasMore && last ? await writeScopedCursor(last.createdAt, last.id, "icvs", undefined, env.WORKFLOW_CURSOR_SIGNING_KEY) : null });
      }
      if (request.method === "POST" && !id) {
        const input = await body();
        if (!input || (input.id !== undefined && input.id !== "research-icv") || typeof input.name !== "string" || !input.name.trim() || input.name.length > 160 || input.role !== "research" || !["max-sport", "global"].includes(String(input.domain)))
          return json({ error: "A research ICV name, role and supported domain are required" }, 400);
        const now = new Date().toISOString();
        try {
          await env.DB.batch([
            env.DB.prepare("INSERT INTO icv_registry(id,name,role,domain,status,supervisor,description,created_at,updated_at,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?)")
              .bind("research-icv", input.name.trim(), "research", input.domain, "inactive", "bemax", null, now, now, identity.id),
            env.DB.prepare("INSERT INTO icv_capabilities(icv_id,capability) VALUES(?,?)").bind("research-icv", "research"),
          ]);
        } catch (cause) { if (constraintFailure(cause)) return json({ error: "ICV registration already exists" }, 409); throw cause; }
        return json({ id: "research-icv", status: "inactive", createdAt: now, updatedAt: now }, 201);
      }
      if (request.method === "POST" && id && action) {
        const target = { activate: "active", suspend: "suspended", archive: "archived" }[action]!;
        try {
          const updated = await env.DB.prepare("UPDATE icv_registry SET status=?,updated_at=?,updated_by=? WHERE id=? RETURNING id,status")
            .bind(target, new Date().toISOString(), identity.id, id).first();
          return updated ? json(updated) : json({ error: "ICV not found" }, 404);
        } catch (cause) { if (constraintFailure(cause)) return json({ error: "Invalid ICV transition" }, 409); throw cause; }
      }
      return json({ error: "Method not allowed" }, 405);
    }
    if (workflow) {
      const [, id, action] = workflow;
      if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
      const task = await env.DB.prepare(`SELECT s.workflow_id,s.selected_icv,s.assignment_id,w.status FROM supervised_research s JOIN workflows w ON w.workflow_id=s.workflow_id WHERE s.workflow_id=?`).bind(id).first<{ status: string; selected_icv: string | null; assignment_id: string | null }>();
      if (!task) return json({ error: "Supervised workflow not found" }, 404);
      if (action === "resolve") {
        if (task.status !== "queued" || task.assignment_id) return json({ error: "Workflow cannot be resolved in its current state" }, 409);
        const icv = await env.DB.prepare(`SELECT i.id FROM icv_registry i JOIN icv_capabilities c ON c.icv_id=i.id WHERE i.id='research-icv' AND i.role='research' AND i.status='active' AND i.domain IN ('max-sport','global') AND c.capability='research' LIMIT 1`).first<{ id: string }>();
        if (!icv) return json({ error: "No active research ICV is registered" }, 409);
        const updated = await env.DB.prepare("UPDATE supervised_research SET selected_icv=? WHERE workflow_id=? AND assignment_id IS NULL AND EXISTS(SELECT 1 FROM workflows WHERE workflow_id=? AND status='queued') RETURNING workflow_id")
          .bind(icv.id, id, id).first();
        return updated ? json({ workflowId: id, resolvedCapability: "research", selectedIcv: icv.id }) : json({ error: "Workflow changed concurrently" }, 409);
      }
      if (task.status === "completed") return json({ workflowId: id, status: "completed" });
      const result = await env.DB.prepare("SELECT result_id FROM workflow_results WHERE workflow_id=? AND accepted_at IS NOT NULL").bind(id).first();
      if (task.status !== "running" || !task.assignment_id || !result) return json({ error: "An accepted result and running assignment are required" }, 409);
      const now = new Date().toISOString();
      try {
        await env.DB.batch([
          env.DB.prepare("UPDATE icv_assignments SET status='completed',completed_at=? WHERE id=? AND workflow_id=? AND status='running'").bind(now, task.assignment_id, id),
          env.DB.prepare("UPDATE workflows SET status='review',payload=json_set(payload,'$.status','review'),updated_at=?,updated_by=?,revision=revision+1 WHERE workflow_id=? AND status='running'").bind(now, identity.id, id),
          env.DB.prepare("UPDATE workflows SET status='completed',progress=100,payload=json_set(payload,'$.status','completed','$.progress',100,'$.completedAt',?),updated_at=?,updated_by=?,revision=revision+1 WHERE workflow_id=? AND status='review'").bind(now, now, identity.id, id),
          ...guard(env, "EXISTS(SELECT 1 FROM workflows WHERE workflow_id=? AND status='completed') AND EXISTS(SELECT 1 FROM icv_assignments WHERE id=? AND workflow_id=? AND status='completed')", id!, task.assignment_id, id!),
        ]);
      } catch (cause) { if (constraintFailure(cause)) return json({ error: "Workflow changed concurrently" }, 409); throw cause; }
      return json({ workflowId: id, status: "completed" });
    }
    if (assignments) {
      const [, id, action] = assignments;
      if (request.method === "GET" && !action) {
        const workflowId = new URL(request.url).searchParams.get("workflowId");
        if (workflowId !== null && !validId(workflowId)) return json({ error: "Invalid workflow ID" }, 400);
        const content = governor || identity.role === "Executive" ? "r.source_text AS sourceText,r.generated_text AS generatedText,r.summary" : "NULL AS sourceText,NULL AS generatedText,NULL AS summary";
        const fields = `SELECT a.id AS assignmentId,a.workflow_id AS workflowId,a.icv_id AS icvId,a.status,a.assigned_by AS assignedBy,a.assigned_at AS assignedAt,a.completed_at AS completedAt,r.result_id AS resultId,${content},r.accepted_at AS acceptedAt FROM icv_assignments a JOIN supervised_research s ON s.assignment_id=a.id LEFT JOIN workflow_results r ON r.assignment_id=a.id`;
        if (id) {
          const row = await env.DB.prepare(`${fields} WHERE a.id=?`).bind(id).first();
          return row ? json(row) : json({ error: "Assignment not found" }, 404);
        }
        const params = pageParams(new URL(request.url));
        const position = params.cursor ? await readScopedCursor(params.cursor, "assignments", workflowId ?? undefined, env.WORKFLOW_CURSOR_SIGNING_KEY) : undefined;
        const clauses = [], values: (string | number)[] = [];
        if (workflowId) { clauses.push("a.workflow_id=?"); values.push(workflowId); }
        if (position) { clauses.push("(a.assigned_at<? OR (a.assigned_at=? AND a.id<?))"); values.push(position.createdAt, position.createdAt, position.id); }
        values.push(params.limit + 1);
        const where = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
        const rows = (await env.DB.prepare(`${fields}${where} ORDER BY a.assigned_at DESC,a.id DESC LIMIT ?`).bind(...values).all<{ assignmentId: string; assignedAt: string }>()).results;
        const items = rows.slice(0, params.limit), last = items.at(-1), hasMore = rows.length > params.limit;
        return json({ items, hasMore, nextCursor: hasMore && last ? await writeScopedCursor(last.assignedAt, last.assignmentId, "assignments", workflowId ?? undefined, env.WORKFLOW_CURSOR_SIGNING_KEY) : null });
      }
      if (request.method === "POST" && !id) {
        const input = await body();
        if (!input || !validId(input.workflowId) || !validId(input.icvId)) return json({ error: "Workflow and ICV IDs are required" }, 400);
        const assignmentId = crypto.randomUUID(), now = new Date().toISOString();
        try {
          await env.DB.batch([
            env.DB.prepare(`INSERT INTO icv_assignments(id,workflow_id,icv_id,status,assigned_by,assigned_at)
              SELECT ?,s.workflow_id,s.selected_icv,'assigned',?,? FROM supervised_research s JOIN workflows w ON w.workflow_id=s.workflow_id JOIN icv_registry i ON i.id=s.selected_icv
              WHERE s.workflow_id=? AND s.selected_icv=? AND s.assignment_id IS NULL AND w.status='queued' AND i.status='active'`)
              .bind(assignmentId, identity.id, now, input.workflowId, input.icvId),
            env.DB.prepare("UPDATE supervised_research SET assignment_id=? WHERE workflow_id=? AND assignment_id IS NULL AND EXISTS(SELECT 1 FROM icv_assignments WHERE id=?)")
              .bind(assignmentId, input.workflowId, assignmentId),
            ...guard(env, "EXISTS(SELECT 1 FROM supervised_research WHERE workflow_id=? AND assignment_id=?)", input.workflowId, assignmentId),
          ]);
        } catch (cause) { if (constraintFailure(cause)) return json({ error: "Assignment requires a resolved active ICV and queued workflow" }, 409); throw cause; }
        return json({ assignmentId, status: "assigned", assignedAt: now }, 201);
      }
      if (request.method === "POST" && id && action === "execute") {
        const input = await body();
        if (!input || typeof input.sourceText !== "string" || !input.sourceText.trim() || input.sourceText.length > 6000) return json({ error: "Source text of up to 6000 characters is required" }, 400);
        const task = await env.DB.prepare(`SELECT s.workflow_id AS workflowId,s.selected_icv AS icvId FROM supervised_research s JOIN icv_assignments a ON a.id=s.assignment_id WHERE a.id=?`).bind(id).first<{ workflowId: string; icvId: string }>();
        if (!task) return json({ error: "Assignment not found" }, 404);
        const op = crypto.randomUUID(), now = new Date().toISOString();
        try {
          await env.DB.batch([
            env.DB.prepare("UPDATE icv_assignments SET status='accepted' WHERE id=? AND status='assigned'").bind(id),
            env.DB.prepare("UPDATE workflows SET status='running',payload=json_set(payload,'$.status','running','$.assignedIcvs',json_array(?)),updated_at=?,updated_by=?,revision=revision+1 WHERE workflow_id=? AND status='queued'").bind(task.icvId, now, identity.id, task.workflowId),
            env.DB.prepare("UPDATE icv_assignments SET status='running' WHERE id=? AND status='accepted'").bind(id),
            env.DB.prepare("UPDATE supervised_research SET execution_id=? WHERE workflow_id=? AND assignment_id=? AND execution_id IS NULL").bind(op, task.workflowId, id),
            ...guard(env, "EXISTS(SELECT 1 FROM supervised_research s JOIN workflows w ON w.workflow_id=s.workflow_id JOIN icv_assignments a ON a.id=s.assignment_id WHERE s.workflow_id=? AND s.assignment_id=? AND s.execution_id=? AND w.status='running' AND a.status='running')", task.workflowId, id, op),
          ]);
        } catch (cause) { if (constraintFailure(cause)) return json({ error: "Assignment is unavailable or already started" }, 409); throw cause; }
        try {
          const prompt = `Summarize only the supplied research text. Do not invent facts or present unverified legal conclusions. Clearly note uncertainty.\n\nSOURCE TEXT:\n${input.sourceText}`;
          const result = await inferWorkersAI(env, env.BEEMAX_REASONING_MODEL ?? FREE_TIER_BUDGET.defaultModel, { messages: [{ role: "user", content: prompt }] }, op, { actorId: identity.id, conversationId: task.workflowId });
          const output = (result.output as { text?: unknown } | undefined)?.text;
          if (typeof output !== "string" || !output.trim() || output.length > 16000) throw new Error("Invalid result");
          const saved = await env.DB.prepare(`INSERT INTO workflow_results(result_id,workflow_id,assignment_id,icv_id,source_text,generated_text,created_at)
            SELECT ?,s.workflow_id,s.assignment_id,s.selected_icv,?,?,? FROM supervised_research s JOIN icv_assignments a ON a.id=s.assignment_id JOIN workflows w ON w.workflow_id=s.workflow_id
            WHERE s.workflow_id=? AND s.execution_id=? AND a.status='running' AND w.status='running' RETURNING result_id`)
            .bind(crypto.randomUUID(), input.sourceText, output, new Date().toISOString(), task.workflowId, op).first();
          if (!saved) throw new Error("Workflow changed during execution");
          return json({ assignmentId: id, status: "running" });
        } catch {
          const failedAt = new Date().toISOString();
          await env.DB.batch([
            env.DB.prepare("UPDATE icv_assignments SET status='failed' WHERE id=? AND status='running'").bind(id),
            env.DB.prepare("UPDATE workflows SET status='failed',payload=json_set(payload,'$.status','failed'),updated_at=?,updated_by=?,revision=revision+1 WHERE workflow_id=? AND status='running'").bind(failedAt, identity.id, task.workflowId),
          ]);
          const current = await env.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(task.workflowId).first<{ status: string }>();
          return current?.status === "cancelled" ? json({ error: "Workflow was cancelled during execution" }, 409)
            : json({ error: "Research executor unavailable", retriable: true }, 503);
        }
      }
      if (request.method === "POST" && id && action === "result") {
        const input = await body();
        if (!input || typeof input.summary !== "string" || !input.summary.trim() || input.summary.length > 5000 || (input.artifacts !== undefined && (!Array.isArray(input.artifacts) || !input.artifacts.every((x) => typeof x === "string" && x.length <= 1000))) || (input.metadata !== undefined && (!input.metadata || typeof input.metadata !== "object" || Array.isArray(input.metadata)))) return json({ error: "A valid reviewed summary is required" }, 400);
        const result = await env.DB.prepare(`UPDATE workflow_results SET summary=?,artifacts=?,metadata=?,accepted_by=?,accepted_at=? WHERE assignment_id=? AND accepted_at IS NULL AND EXISTS(SELECT 1 FROM icv_assignments a JOIN workflows w ON w.workflow_id=a.workflow_id WHERE a.id=? AND a.status='running' AND w.status='running') RETURNING result_id AS resultId`)
          .bind(input.summary.trim(), JSON.stringify(input.artifacts ?? []), JSON.stringify(input.metadata ?? {}), identity.id, new Date().toISOString(), id, id).first();
        return result ? json({ ...result, status: "accepted" }) : json({ error: "A generated result awaiting review was not found" }, 409);
      }
      return json({ error: "Method not allowed" }, 405);
    }
    return null;
  } catch (cause) {
    if (cause instanceof Error && ["Invalid cursor", "Invalid query"].includes(cause.message)) return json({ error: cause.message }, 400);
    if (cause instanceof Error && cause.message === "Cursor signing is not configured") return json({ error: cause.message }, 503);
    return json({ error: "Supervised workflow service is unavailable" }, 503);
  }
}
