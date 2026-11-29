import type { Env } from "../types";

const json = (body: unknown, status = 200) => Response.json(body, { status });
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const statuses = new Set(["planned", "active", "paused", "retired"]);
const fields = ["id", "slug", "name", "category", "status", "description", "ownerIcv", "metadata", "createdAt", "updatedAt"] as const;
type DomainStatus = "planned" | "active" | "paused" | "retired";
interface DomainInput {
  slug?: string;
  name?: string;
  category?: string;
  status?: DomainStatus;
  description?: string;
  ownerIcv?: string | null;
  metadata?: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateInput(value: unknown, partial: boolean): { input?: DomainInput; error?: string } {
  if (!isRecord(value)) return { error: "Expected a JSON object" };
  const allowed = new Set(["slug", "name", "category", "status", "description", "ownerIcv", "metadata"]);
  if (Object.keys(value).some((key) => !allowed.has(key))) return { error: "Request contains an unsupported field" };
  if (!partial && (!["slug", "name", "category"].every((key) => typeof value[key] === "string")))
    return { error: "slug, name, and category are required" };
  if ("slug" in value && (typeof value.slug !== "string" || value.slug.length > 80 || !slugPattern.test(value.slug)))
    return { error: "slug must be lowercase letters and numbers separated by single hyphens (max 80 characters)" };
  if ("name" in value && (typeof value.name !== "string" || value.name.trim().length < 1 || value.name.trim().length > 120))
    return { error: "name must contain 1–120 characters" };
  if ("category" in value && (typeof value.category !== "string" || value.category.trim().length < 1 || value.category.trim().length > 80))
    return { error: "category must contain 1–80 characters" };
  if ("status" in value && (typeof value.status !== "string" || !statuses.has(value.status)))
    return { error: "status must be planned, active, paused, or retired" };
  if ("description" in value && (typeof value.description !== "string" || value.description.length > 2000))
    return { error: "description must be a string of at most 2000 characters" };
  if ("ownerIcv" in value && value.ownerIcv !== null && (typeof value.ownerIcv !== "string" || value.ownerIcv.length < 1 || value.ownerIcv.length > 120))
    return { error: "ownerIcv must be null or a string of 1–120 characters" };
  if ("metadata" in value) {
    if (!isRecord(value.metadata)) return { error: "metadata must be a JSON object" };
    try {
      if (new TextEncoder().encode(JSON.stringify(value.metadata)).byteLength > 8192)
        return { error: "metadata must not exceed 8192 bytes" };
    } catch {
      return { error: "metadata must be JSON serializable" };
    }
  }
  return { input: value as DomainInput };
}

async function readJson(request: Request): Promise<{ value?: unknown; error?: string }> {
  const declaredLength = Number(request.headers.get("Content-Length") ?? 0);
  if (declaredLength > 16_384) return { error: "Request body is too large" };
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > 16_384) return { error: "Request body is too large" };
    return { value: JSON.parse(text) as unknown };
  } catch {
    return { error: "Request body must be valid JSON" };
  }
}

function selectColumns() {
  return `id, slug, name, category, status, description, owner_icv AS ownerIcv,
    json(metadata) AS metadata, created_at AS createdAt, updated_at AS updatedAt`;
}

export async function umbrellaDomainApi(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/api/domains" && !url.pathname.startsWith("/api/domains/")) return null;

  if (url.pathname === "/api/domains") {
    if (request.method === "GET") {
      const limitValue = url.searchParams.get("limit");
      const limit = limitValue === null ? 100 : Number(limitValue);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        return json({ error: "limit must be an integer from 1 to 100" }, 400);
      const status = url.searchParams.get("status");
      const category = url.searchParams.get("category");
      if (status !== null && !statuses.has(status)) return json({ error: "Invalid status filter" }, 400);
      if (category !== null && (category.length < 1 || category.length > 80)) return json({ error: "Invalid category filter" }, 400);
      const where: string[] = [];
      const bindings: (string | number)[] = [];
      if (status) { where.push("status = ?"); bindings.push(status); }
      if (category) { where.push("category = ?"); bindings.push(category); }
      const rows = await env.DB.prepare(
        `SELECT ${selectColumns()} FROM umbrella_domains ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY name, id LIMIT ?`,
      ).bind(...bindings, limit).all();
      return json({ items: rows.results, limit });
    }
    if (request.method === "POST") {
      const body = await readJson(request);
      if (body.error) return json({ error: body.error }, 400);
      const checked = validateInput(body.value, false);
      if (checked.error) return json({ error: checked.error }, 400);
      const input = checked.input!;
      const now = Math.floor(Date.now() / 1000);
      const id = crypto.randomUUID();
      try {
        await env.DB.prepare(
          `INSERT INTO umbrella_domains (id, slug, name, category, status, description, owner_icv, metadata, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(id, input.slug!, input.name!.trim(), input.category!.trim(), input.status ?? "planned", input.description ?? "", input.ownerIcv ?? null, JSON.stringify(input.metadata ?? {}), now, now).run();
      } catch (error) {
        if (String(error).toLowerCase().includes("unique")) return json({ error: "A domain with this slug already exists" }, 409);
        throw error;
      }
      const row = await env.DB.prepare(`SELECT ${selectColumns()} FROM umbrella_domains WHERE id = ?`).bind(id).first();
      return json(row, 201);
    }
    return json({ error: "Method not allowed" }, 405);
  }

  const match = url.pathname.match(/^\/api\/domains\/([^/]+)$/);
  if (!match) return json({ error: "Domain route not found" }, 404);
  let key: string;
  try { key = decodeURIComponent(match[1]); } catch { return json({ error: "Invalid domain ID" }, 400); }
  if (request.method === "GET") {
    const row = await env.DB.prepare(`SELECT ${selectColumns()} FROM umbrella_domains WHERE id = ? OR slug = ?`).bind(key, key).first();
    return row ? json(row) : json({ error: "Domain not found" }, 404);
  }
  if (request.method === "PUT") {
    const body = await readJson(request);
    if (body.error) return json({ error: body.error }, 400);
    const checked = validateInput(body.value, true);
    if (checked.error) return json({ error: checked.error }, 400);
    const input = checked.input!;
    if (Object.keys(input).length === 0) return json({ error: "At least one supported field is required" }, 400);
    const columns: Record<keyof DomainInput, string> = {
      slug: "slug", name: "name", category: "category", status: "status",
      description: "description", ownerIcv: "owner_icv", metadata: "metadata",
    };
    const assignments: string[] = [];
    const values: (string | null)[] = [];
    for (const keyName of Object.keys(input) as (keyof DomainInput)[]) {
      assignments.push(`${columns[keyName]} = ?`);
      const value = input[keyName];
      values.push(keyName === "metadata" ? JSON.stringify(value) : value === null ? null : String(value));
    }
    assignments.push("updated_at = ?");
    const now = Math.floor(Date.now() / 1000);
    const result = await env.DB.prepare(
      `UPDATE umbrella_domains SET ${assignments.join(", ")} WHERE id = ? OR slug = ?`,
    ).bind(...values, String(now), key, key).run();
    if (!result.meta.changes) return json({ error: "Domain not found" }, 404);
    const row = await env.DB.prepare(`SELECT ${selectColumns()} FROM umbrella_domains WHERE id = ? OR slug = ?`).bind(key, key).first();
    return json(row);
  }
  return json({ error: "Method not allowed" }, 405);
}
