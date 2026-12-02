import type { Env } from "../types.js";
import { staffIdentity } from "../access.js";
import { readObject } from "../customer-auth.js";
import { MemoryConsolidator } from "../bemax/memory-consolidation/consolidator.js";
import { ConversationRepository } from "../bemax/conversation/repository.js";
import { MemoryGraph } from "../bemax/memory-graph/graph.js";
import { D1MemoryRepository } from "../bemax/retrieval/d1-repository.js";
import { MemoryRetrievalService } from "../bemax/retrieval/service.js";
import { ContextReasoner } from "../bemax/reasoning/context-reasoner.js";
import { BemaxRuntime } from "../bemax/runtime/engine.js";
import type { LLMProvider } from "../bemax/providers/provider.js";
import { WorkersAiChatProvider } from "../bemax/providers/workers-ai-chat.js";
import { providerConfig, routeProvider } from "../providers.js";
import { searchWeb } from "../bemax/web/search.js";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

class PortalRoutedLLMProvider implements LLMProvider {
  readonly name = "portal-provider-router";
  constructor(private readonly env: Env, private readonly model: string, private readonly capability: string, private readonly requiredProviderId?: string) {}

  async chat(prompt: string): Promise<string> {
    const result = await routeProvider(this.env, this.capability, this.model, {
      messages: [{ role: "user", content: prompt }],
    }, crypto.randomUUID(), this.requiredProviderId);
    if (typeof result.output === "string") return result.output;
    if (result.output && typeof result.output === "object" && "text" in result.output && typeof result.output.text === "string") return result.output.text;
    throw new Error("Configured inference provider returned no text output");
  }

  async summarize(text: string): Promise<string> { return this.chat(`Summarize faithfully without adding facts:\n\n${text.slice(0, 20_000)}`); }
  async embed(_text: string): Promise<number[]> { throw new Error("Embedding is not configured for the current Portal provider route"); }
}

/** Authenticated runtime endpoint; it uses the configured Portal inference gateway and D1 memory. */
export async function handleBemaxChat(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const identity = await staffIdentity(request, env);
  if (!identity) return json({ error: "Staff sign-in required" }, 401);
  if (identity.role === "Read Only") return json({ error: "Write access required" }, 403);

  let body: Record<string, unknown>;
  try { body = await readObject(request); } catch { return json({ error: "Expected a valid JSON object" }, 400); }
  if (typeof body.conversationId !== "string" || !body.conversationId.trim() || body.conversationId.length > 200 ||
    typeof body.message !== "string" || !body.message.trim() || body.message.length > 20_000 ||
    (body.webSearch !== undefined && typeof body.webSearch !== "boolean")) {
    return json({ error: "conversationId and message are required" }, 400);
  }

  const temporary = env.BEEMAX_REASONING_PROVIDER === "workers-ai";
  const configs = providerConfig(env);
  const configured = configs.find((provider) => provider.type === "beemax") ??
    configs.find((provider) => provider.enabled && provider.credentialConfigured && provider.models.length &&
      (provider.capabilities.includes("reasoning") || provider.capabilities.includes("chat")));
  if (!temporary && (!configured || !configured.enabled || !configured.credentialConfigured ||
    !(configured.capabilities.includes("reasoning") || configured.capabilities.includes("chat")) ||
    (configured.type === "beemax" ? !env.BEEMAX_MODEL : !env.INTELLIGENCE_GATEWAY)))
    return json({ error: "No reasoning provider is configured" }, 503);

  try {
    const conversationRepository = new ConversationRepository(env.DB);
    const conversation = await conversationRepository.get(body.conversationId, identity.id);
    if (!conversation) return json({ error: "Conversation not found" }, 404);
    const cloud = temporary ? new WorkersAiChatProvider(env) : undefined;
    const webSources = body.webSearch === true ? await searchWeb(env, body.message) : [];

    const graph = new MemoryGraph(env.DB);
    const memoryRepository = new D1MemoryRepository(env.DB);
    const retrieval = new MemoryRetrievalService(memoryRepository);
    const memories = cloud ? [] : await retrieval.retrieve(body.message, identity.id, 100);
    const provider = cloud ?? new PortalRoutedLLMProvider(env, configured!.models[0]!,
      configured!.capabilities.includes("reasoning") ? "reasoning" : "chat", configured!.type === "beemax" ? configured!.id : undefined);
    const reasoner = new ContextReasoner(provider);
    const runtime = new BemaxRuntime(reasoner, new MemoryConsolidator(identity.id));

    await conversationRepository.append({ conversationId: conversation.id, ownerId: identity.id, role: "user", content: body.message });
    const result = await runtime.process({ conversationId: conversation.id, message: body.message }, memories, webSources);

    if (cloud) {
      await conversationRepository.append({ conversationId: conversation.id, ownerId: identity.id, role: "assistant",
        content: result.response, metadata: { provider: cloud.name, model: cloud.model, callId: cloud.callId,
          trainingEligible: false, ...(webSources.length ? { webSources } : {}) } });
      return json({ ...result, memoriesCreated: [], provider: cloud.name, model: cloud.model });
    }

    // Persist only the memories derived by this turn and then link them within this owner's graph.
    const history = await conversationRepository.messages(conversation.id, identity.id, 2);
    const exchange = history.filter((message) => message.role !== "system" && message.metadata?.trainingEligible !== false).map((message) => ({
      id: message.id, conversationId: message.conversationId, role: message.role as "user" | "assistant",
      content: message.content, timestamp: message.createdAt,
    }));
    const consolidation = new MemoryConsolidator(identity.id).consolidate(exchange);
    for (const memory of consolidation.memories) await graph.addNode({ ownerId: identity.id, type: memory.type,
      label: memory.title, content: memory.summary, metadata: { confidence: memory.confidence, sourceMessageIds: memory.sourceMessageIds ?? [], source: "conversation-consolidation" } });
    // Existing graph records are durable; generated link candidates are intentionally omitted here because
    // addNode assigns canonical persisted IDs distinct from the consolidator's temporary candidate IDs.
    await conversationRepository.append({ conversationId: conversation.id, ownerId: identity.id, role: "assistant",
      content: result.response, metadata: { confidence: result.confidence, memoriesUsed: result.memoriesUsed, ...(webSources.length ? { webSources } : {}) } });
    return json(body.webSearch === true ? { ...result, webSources } : result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "BEMAX request failed";
    return json({ error: message }, 503);
  }
}
