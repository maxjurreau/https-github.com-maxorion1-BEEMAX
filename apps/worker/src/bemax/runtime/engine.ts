import type { Message } from "../conversation/compat.js";
import type { MemoryNode } from "../memory-graph/types.js";
import type { ContextReasoner, RecentConversationMessage } from "../reasoning/context-reasoner.js";
import type { MemoryConsolidator } from "../memory-consolidation/consolidator.js";
import type { BemaxResponse, UserRequest } from "./runtime.js";
import type { WebSource } from "../web/search.js";

/** Request-scoped prototype flow: reason over supplied memory, then extract candidates from this exchange. */
export class BemaxRuntime {
  constructor(
    private readonly reasoner: ContextReasoner,
    private readonly consolidator: MemoryConsolidator,
  ) {}

  async process(request: UserRequest, memories: MemoryNode[], webSources: WebSource[] = [], history: RecentConversationMessage[] = []): Promise<BemaxResponse> {
    const conversationId = request.conversationId.trim();
    const message = request.message.trim();
    if (!conversationId || conversationId.length > 200) throw new Error("A valid conversationId is required");
    if (!message || message.length > 20_000) throw new Error("Message must be between 1 and 20000 characters");

    const result = await this.reasoner.reason(message, memories, webSources, history);
    const now = new Date().toISOString();
    const exchange: Message[] = [
      { id: crypto.randomUUID(), conversationId, role: "user", content: message, timestamp: now },
      { id: crypto.randomUUID(), conversationId, role: "assistant", content: result.response, timestamp: now },
    ];
    const consolidation = this.consolidator.consolidate(exchange);
    const confidence = result.evidence.length
      ? result.evidence.reduce((sum, item) => sum + item.confidence, 0) / result.evidence.length
      : 0;

    return {
      response: result.response,
      memoriesUsed: result.evidence.map((item) => item.id),
      confidence: Number(confidence.toFixed(2)),
      memoriesCreated: consolidation.memories.map((memory) => memory.id),
      ...(webSources.length ? { webSources } : {}),
    };
  }
}
