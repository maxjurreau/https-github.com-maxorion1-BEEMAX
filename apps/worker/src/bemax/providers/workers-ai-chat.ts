import type { Env } from "../../types.js";
import type { LLMProvider } from "./provider.js";
import type { ReasoningResponse } from "./reasoning-adapter.js";
import { createBemaxReasoningAdapterFromEnv } from "./reasoning-adapter.js";

// Published gross USD per million tokens, expressed as nanodollars per token.
const rates = new Map([
  ["@cf/openai/gpt-oss-20b", { input: 200, output: 300 }],
  ["@cf/openai/gpt-oss-120b", { input: 350, output: 750 }],
]);
const maxContextTokens = 128_000;
const maxTokens = 2048;
const policyVersion = "workers-ai-chat-v1";

export class WorkersAiChatProvider implements LLMProvider {
  readonly name = "workers-ai-temp";
  readonly callId = crypto.randomUUID();
  readonly model: string;
  private readonly traceId = crypto.randomUUID();
  private readonly adapter;
  private readonly budget: number;
  private readonly rate;

  constructor(private readonly env: Env) {
    this.model = env.BEEMAX_REASONING_MODEL ?? "@cf/openai/gpt-oss-20b";
    const rate = rates.get(this.model);
    if (!rate) throw new Error("Workers AI model has no published rate configured");
    this.rate = rate;
    const value = env.BEEMAX_WORKERS_AI_BUDGET_USD ?? "";
    this.budget = Math.round(Number(value) * 1e9);
    if (!/^\d+(?:\.\d{1,9})?$/.test(value) || !Number.isSafeInteger(this.budget) || this.budget <= 0) {
      throw new Error("Workers AI requires a positive lifetime budget");
    }
    this.adapter = createBemaxReasoningAdapterFromEnv(env);
  }

  async chat(prompt: string): Promise<string> {
    const reserve = maxContextTokens * this.rate.input + maxTokens * this.rate.output;
    // D1 writes serialize. Claim and check budget in one statement before calling Cloudflare.
    const claim = await this.env.DB.prepare(`
      INSERT INTO bemax_workers_ai_calls (call_id, trace_id, policy_version, model, status, reserved_nano_usd)
      SELECT ?, ?, ?, ?, 'reserved', ?
      WHERE (SELECT COALESCE(SUM(COALESCE(reconciled_cost_nano_usd, estimated_cost_nano_usd, reserved_nano_usd)), 0)
             FROM bemax_workers_ai_calls) <= ?
      ON CONFLICT(call_id) DO NOTHING
    `).bind(this.callId, this.traceId, policyVersion, this.model, reserve, this.budget - reserve).run();
    if (claim.meta.changes !== 1) throw new Error("Workers AI budget unavailable or call already recorded");

    let res: ReasoningResponse;
    try {
      res = await this.adapter.complete({
        messages: [{ role: "user", content: prompt }],
        maxTokens,
        lineage: { runId: this.callId, traceId: this.traceId, policyVersion },
      });
    } catch (error) {
      // A failed or interrupted request may have incurred usage. Keep its full reservation.
      await this.env.DB.prepare("UPDATE bemax_workers_ai_calls SET status = 'failed' WHERE call_id = ?")
        .bind(this.callId).run();
      throw error;
    }

    const input = res.usage?.promptTokens;
    const output = res.usage?.completionTokens;
    const cost = input !== undefined && output !== undefined ? input * this.rate.input + output * this.rate.output : null;
    const estimate = Number.isSafeInteger(cost) ? cost : null;
    const total = input !== undefined && output !== undefined && Number.isSafeInteger(input + output) ? input + output : null;
    await this.env.DB.prepare(`
      UPDATE bemax_workers_ai_calls
      SET status = ?, provider_call_id = ?, prompt_tokens = ?, completion_tokens = ?, total_tokens = ?, estimated_cost_nano_usd = ?
      WHERE call_id = ?
    `).bind(estimate === null ? "usage_unavailable" : "estimated", res.rawId ?? null,
      input ?? null, output ?? null, res.usage?.totalTokens ?? total, estimate, this.callId).run();
    return res.content;
  }

  async summarize(text: string): Promise<string> { return this.chat(`Summarize faithfully:\n${text}`); }
  async embed(_text: string): Promise<number[]> { throw new Error("Workers AI chat does not support embedding"); }
}
