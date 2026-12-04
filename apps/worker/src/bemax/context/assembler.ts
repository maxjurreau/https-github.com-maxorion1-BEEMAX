import type { MemoryRetriever, MemorySearchOptions } from "../memory-graph/retrieval.js";
import type { MemoryNode } from "../memory-graph/types.js";
import { rankEvidence, type RankedEvidence, ContextRanker } from "./ranker.js";
import { ContextBudget, fitContextBudget, type TokenContextBudget } from "./budget.js";
import type { ContextRequest, ContextWindow } from "./types.js";

export interface AssembledContext {
  query: string;
  evidence: RankedEvidence[];
  text: string;
  estimatedTokens: number;
}

export class ContextAssembler {
  private readonly ranker = new ContextRanker();
  private readonly itemBudget = new ContextBudget();

  constructor(
    private readonly retriever?: MemoryRetriever,
    private readonly budget: TokenContextBudget = { maxTokens: 4_000 },
  ) {}

  assemble(request: ContextRequest, memories: MemoryNode[]): ContextWindow;
  assemble(input: Omit<MemorySearchOptions, "query"> & { query: string }): Promise<AssembledContext>;
  assemble(
    request: ContextRequest | (Omit<MemorySearchOptions, "query"> & { query: string }),
    memories?: MemoryNode[],
  ): ContextWindow | Promise<AssembledContext> {
    if (memories) {
      const selected = this.itemBudget.trim(this.ranker.rank(memories, request.query), "maxItems" in request ? request.maxItems : undefined);
      return { memories: selected, evidence: selected.filter((memory) => memory.type === "evidence"), totalItems: selected.length };
    }
    if (!this.retriever) throw new Error("A MemoryRetriever is required for database-backed context assembly");
    return this.assembleRetrieved(request as Omit<MemorySearchOptions, "query"> & { query: string });
  }

  private async assembleRetrieved(input: Omit<MemorySearchOptions, "query"> & { query: string }): Promise<AssembledContext> {
    const nodes = await this.retriever!.search({ ...input, limit: input.limit ?? 100 });
    const ranked = rankEvidence(input.query, nodes);
    const evidence = fitContextBudget(ranked, this.budget);
    const text = evidence.map((item) => `[${item.type} | ${item.id} | confidence ${item.confidence.toFixed(2)}] ${item.title}\n${item.summary}`).join("\n\n");
    return { query: input.query, evidence, text, estimatedTokens: Math.ceil(text.length / 4) };
  }
}
