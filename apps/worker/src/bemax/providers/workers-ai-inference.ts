import type { Env } from "../../types.js";
import { WorkersAIProvider } from "./workers-ai.js";
import { FREE_TIER_BUDGET, neuronReservation, WorkersAINeuronLedger } from "./workers-ai-budget.js";
import type { ProviderMessage } from "./provider.js";
import { ProviderRequestError } from "./provider.js";

export class WorkersAIInferenceError extends Error {
  constructor(readonly stage: "initialization" | "inference" | "validation" | "accounting", readonly failureType: string, readonly upstreamHttpStatus?: number) {
    super("Workers AI inference is unavailable");
  }
}

/** Runs an explicitly selected Free-plan request behind a persistent, conservative reservation. */
export async function inferWorkersAI(
  env: Env, model: string, input: unknown, operationId: string,
  lineage?: { actorId: string; conversationId: string },
): Promise<Record<string, unknown>> {
  const limit = Number(env.BEEMAX_DAILY_FREE_NEURON_LIMIT ?? FREE_TIER_BUDGET.dailyFreeNeuronLimit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > FREE_TIER_BUDGET.dailyFreeNeuronLimit ||
      !env.BEEMAX_MAX_BILLED_USD || Number(env.BEEMAX_MAX_BILLED_USD) !== 0 ||
      !env.CLOUDFLARE_ACCOUNT_ID || !env.CLOUDFLARE_API_TOKEN || model !== (env.BEEMAX_REASONING_MODEL ?? FREE_TIER_BUDGET.defaultModel))
    throw new Error("Workers AI configuration is incomplete");
  if (!input || typeof input !== "object" || !Array.isArray((input as { messages?: unknown }).messages))
    throw new Error("Invalid inference request");
  const messages = (input as { messages: unknown[] }).messages;
  if (messages.length !== 1 || !messages[0] || typeof messages[0] !== "object") throw new Error("Invalid inference request");
  const message = messages[0] as { role?: unknown; content?: unknown };
  if (message.role !== "user" || typeof message.content !== "string" || !message.content.trim() || message.content.length > 100_000)
    throw new Error("Invalid inference request");

  // Byte-based input estimate plus chat framing allowance. This is a soft local cap;
  // the account's Workers Free plan enforces the account-wide billing limit.
  const maxTokens = 512;
  const inputEstimate = new TextEncoder().encode(message.content).length + 1024;
  const reserved = neuronReservation(model, inputEstimate, maxTokens);
  const day = new Date().toISOString().slice(0, 10);
  const ledger = new WorkersAINeuronLedger(env.DB);
  if (!await ledger.reserve(operationId, day, reserved, limit)) throw new Error("Workers AI daily capacity is exhausted");
  await ledger.insertAccountingRecord({
    callId: operationId, actorId: lineage?.actorId, traceId: operationId, runId: lineage?.conversationId ?? operationId,
    policyVersion: env.BEEMAX_POLICY_VERSION ?? "portal-os1.v0", provider: "workers-ai", sourceClass: "temporary-serverless",
    model, utcDayKey: day, promptTokens: null, completionTokens: null, totalTokens: null,
    estimatedNeuronsUsed: reserved, dailyNeuronsCumulative: await ledger.used(day), dailyNeuronLimit: limit,
    billedCostUsd: null, accountingBasis: "cloudflare_free_tier_neurons", reconciledCostUsd: null,
    reconciledAt: null, displayLabel: "Reserved neurons", hideInUi: true,
  });
  const start = Date.now();
  let stage: WorkersAIInferenceError["stage"] = "initialization";
  try {
    const provider = new WorkersAIProvider(env.CLOUDFLARE_ACCOUNT_ID, env.CLOUDFLARE_API_TOKEN);
    stage = "inference";
    const result = await provider.generate({ model, messages: messages as ProviderMessage[], maxTokens });
    stage = "validation";
    if (result.model !== model) throw new Error("Workers AI returned a different model");
    const promptTokens = result.usage?.inputTokens;
    const completionTokens = result.usage?.outputTokens;
    const validToken = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
    const usageValid = validToken(promptTokens) && promptTokens > 0 && promptTokens <= inputEstimate &&
      validToken(completionTokens) && completionTokens > 0 && completionTokens <= maxTokens;
    // Keep the original reservation if usage is missing or inconsistent. Settlement and
    // accounting commit together, so a storage failure cannot make a call look uncharged.
    const settled = usageValid ? neuronReservation(model, promptTokens, completionTokens) : reserved;
    stage = "accounting";
    await env.DB.batch([
      env.DB.prepare("UPDATE workers_ai_neuron_reservations SET neurons = ? WHERE operation_id = ? AND neurons = ?")
        .bind(settled, operationId, reserved),
      env.DB.prepare(`UPDATE beemax_call_accounting SET status='completed', latency_ms=?, prompt_tokens=?, completion_tokens=?, total_tokens=?,
        estimated_neurons_used=?, daily_neurons_cumulative=(SELECT COALESCE(SUM(neurons), 0) FROM workers_ai_neuron_reservations WHERE utc_day=?) WHERE call_id=?`)
        .bind(Date.now() - start, validToken(promptTokens) ? promptTokens : null, validToken(completionTokens) ? completionTokens : null,
          usageValid ? promptTokens + completionTokens : null, settled, day, operationId),
    ]);
    return { providerId: "workers-ai", operationId, costUsd: 0, output: { text: result.text } };
  } catch (error) {
    await env.DB.prepare("UPDATE beemax_call_accounting SET status='uncertain', latency_ms=? WHERE call_id=?")
      .bind(Date.now() - start, operationId).run();
    const status = error instanceof ProviderRequestError && typeof error.status === "number" &&
      Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : undefined;
    // Never persist arbitrary exception messages or names: they may contain credentials or prompt data.
    const errorName = error instanceof Error ? error.name : "";
    const failureType = ["TypeError", "RangeError", "SyntaxError", "AbortError", "TimeoutError", "ProviderRequestError"].includes(errorName)
      ? errorName : "Error";
    throw new WorkersAIInferenceError(stage, failureType, status);
  }
}
