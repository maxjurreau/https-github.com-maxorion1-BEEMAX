import type { ProviderTask } from "./registry.js";
import type { ProviderRouter } from "./router.js";
import type { EmbeddingProvider } from "../embeddings/provider.js";
import type { MemoryNode } from "../memory-graph/types.js";
import type { MemoryRetrievalService } from "../retrieval/service.js";
import type { RankedMemory } from "../embeddings/types.js";

export interface CognitiveProvider {
  readonly id: string;
  reason(prompt: string): Promise<string>;
  embed(text: string): Promise<number[]>;
}

/** MAX-LLM facade: provider choice and vector retrieval stay behind replaceable interfaces. */
export class MaxLLM {
  constructor(
    private readonly router: ProviderRouter,
    private readonly models: Partial<Record<ProviderTask, string>> = {},
    private readonly embedder?: EmbeddingProvider,
    private readonly retrieval?: MemoryRetrievalService,
  ) {}

  chat(message: string): Promise<string> { return this.complete("chat", message); }
  reason(message: string): Promise<string> { return this.complete("reasoning", message); }
  plan(message: string): Promise<string> { return this.complete("planning", message); }
  simulate(message: string): Promise<string> { return this.complete("simulation", message); }
  summarize(message: string): Promise<string> { return this.complete("summary", message); }

  async retrieve(query: string, ownerId: string, limit = 20): Promise<MemoryNode[]> {
    if (!this.retrieval) throw new Error("Memory retrieval is not configured");
    return this.retrieval.retrieve(query, ownerId, limit);
  }

  async semanticRetrieve(query: string, ownerId: string, limit = 20): Promise<RankedMemory[]> {
    if (!this.embedder || !this.retrieval) throw new Error("Semantic retrieval is not configured");
    // Search candidates via the owner-scoped repository, then rank them by embeddings when available.
    const candidates = await this.retrieval.retrieve(query, ownerId, Math.max(limit * 10, 100));
    const queryVector = await this.embedder.embed(query);
    const vectors = await Promise.all(candidates.map(async (memory) => ({ memory, vector: await this.embedder!.embed(`${memory.label}\n${memory.content}`) })));
    const queryMagnitude = Math.sqrt(queryVector.reduce((sum, value) => sum + value * value, 0));
    return vectors.map(({ memory, vector }) => {
      const dot = vector.length === queryVector.length ? vector.reduce((sum, value, i) => sum + value * queryVector[i]!, 0) : 0;
      const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
      return { memoryId: memory.id, memory, score: queryMagnitude && magnitude ? dot / (queryMagnitude * magnitude) : 0 };
    }).filter((item) => Number.isFinite(item.score)).sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.min(limit, 100)));
  }

  private async complete(task: ProviderTask, prompt: string): Promise<string> {
    const normalized = prompt.trim();
    if (!normalized || normalized.length > 100_000) throw new Error("Prompt must be between 1 and 100000 characters");
    const result = await this.router.generate({ task, model: this.models[task] ?? "default", messages: [{ role: "user", content: normalized }] });
    return result.text;
  }
}
