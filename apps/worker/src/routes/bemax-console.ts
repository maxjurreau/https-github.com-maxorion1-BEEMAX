import type { Env } from "../types.js";
import { staffIdentity } from "../access.js";
import { ConversationRepository } from "../bemax/conversation/repository.js";
import { D1MemoryRepository } from "../bemax/retrieval/d1-repository.js";
import { MemoryRetrievalService } from "../bemax/retrieval/service.js";
import { MaxSimTool } from "../bemax/tools/max-sim.js";
import { handleBemaxChat } from "./bemax-runtime.js";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Owner-scoped conversation, memory, and allowlisted tool endpoints for the BEEMAX console. */
export async function bemaxConsoleApi(request: Request, env: Env): Promise<Response | null> {
  const { pathname, searchParams } = new URL(request.url);
  if (pathname === "/api/bemax/chat") return handleBemaxChat(request, env);

  if (pathname === "/api/bemax/conversations") {
    const identity = await staffIdentity(request, env);
    if (!identity) return json({ error: "Staff sign-in required" }, 401);
    if (request.method === "GET") return json(await new ConversationRepository(env.DB).list(identity.id));
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (identity.role === "Read Only") return json({ error: "Write access required" }, 403);
    let body: Record<string, unknown>;
    try { const parsed: unknown = await request.json(); if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Expected a JSON object" }, 400); body = parsed as Record<string, unknown>; }
    catch { return json({ error: "Expected a valid JSON object" }, 400); }
    if (body.title !== undefined && (typeof body.title !== "string" || body.title.length > 160)) return json({ error: "Title must be 160 characters or fewer" }, 400);
    return json(await new ConversationRepository(env.DB).create({ ownerId: identity.id, title: typeof body.title === "string" ? body.title : undefined }), 201);
  }

  const messagesRoute = pathname.match(/^\/api\/bemax\/conversations\/([^/]+)\/messages$/);
  if (messagesRoute) {
    const identity = await staffIdentity(request, env);
    if (!identity) return json({ error: "Staff sign-in required" }, 401);
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
    let conversationId: string;
    try { conversationId = decodeURIComponent(messagesRoute[1]!); } catch { return json({ error: "Invalid conversation ID" }, 400); }
    try { return json(await new ConversationRepository(env.DB).messages(conversationId, identity.id)); }
    catch { return json({ error: "Conversation not found" }, 404); }
  }

  if (pathname === "/api/bemax/memory") {
    const identity = await staffIdentity(request, env);
    if (!identity) return json({ error: "Staff sign-in required" }, 401);
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
    const query = searchParams.get("q")?.trim() ?? "";
    if (!query || query.length > 200) return json({ error: "A memory query of 1–200 characters is required" }, 400);
    try {
      const memories = await new MemoryRetrievalService(new D1MemoryRepository(env.DB)).retrieve(query, identity.id, 12);
      return json(memories.map((memory) => ({ id: memory.id, label: memory.label, content: memory.content,
        confidence: typeof memory.metadata?.confidence === "number" ? memory.metadata.confidence : 0.5, type: memory.type })));
    } catch { return json({ error: "Memory retrieval is unavailable" }, 503); }
  }

  if (pathname === "/api/bemax/tools/execute") {
    const identity = await staffIdentity(request, env);
    if (!identity) return json({ error: "Staff sign-in required" }, 401);
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    let body: Record<string, unknown>;
    try { const parsed: unknown = await request.json(); if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Expected a JSON object" }, 400); body = parsed as Record<string, unknown>; }
    catch { return json({ error: "Expected a valid JSON object" }, 400); }
    if (body.toolId !== "max-sim.latest") return json({ error: "Tool is not allowlisted" }, 400);
    const input = body.input;
    if (!input || typeof input !== "object" || Array.isArray(input) || typeof (input as Record<string, unknown>).gameId !== "string") return json({ error: "MAX-SIM requires a gameId" }, 400);
    try {
      const output = await new MaxSimTool(env).execute(input, { actorId: identity.id, operationId: crypto.randomUUID() });
      return json({ success: true, output });
    } catch (cause) { return json({ error: cause instanceof Error ? cause.message : "MAX-SIM tool failed" }, 503); }
  }
  return null;
}
