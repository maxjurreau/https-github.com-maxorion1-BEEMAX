/** Account billing still requires Cloudflare's Free plan or another account-wide hard limit. */
export const FREE_TIER_BUDGET = Object.freeze({
  maxBilledUsdPerCall: 0,
  maxBilledUsdDaily: 0,
  maxBilledUsdMonthly: 0,
  dailyFreeNeuronLimit: 9_000,
  preflightBufferMultiplier: 1.15,
  defaultModel: "@cf/meta/llama-3.1-8b-instruct-fp8-fast",
});

// Cloudflare's published rates per million tokens. Do not guess rates for unknown models.
const NEURON_RATES: Readonly<Record<string, { input: number; output: number }>> = Object.freeze({
  "@cf/meta/llama-3.1-8b-instruct-fp8-fast": { input: 4_119, output: 34_868 },
  "@cf/meta/llama-3.2-3b-instruct": { input: 4_625, output: 30_475 },
  "@cf/ibm-granite/granite-4.0-h-micro": { input: 1_542, output: 10_158 },
  "@cf/openai/gpt-oss-20b": { input: 18_182, output: 27_273 },
});

/** Compute a buffered reservation from verified upper bounds, not estimated token counts. */
export function neuronReservation(model: string, maxInputTokens: number, maxOutputTokens: number): number {
  const rate = NEURON_RATES[model];
  if (!rate || !Number.isSafeInteger(maxInputTokens) || maxInputTokens < 1 ||
      !Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1) {
    throw new Error("Workers AI requires a known model and bounded token limits");
  }
  const neurons = Math.ceil((maxInputTokens * rate.input + maxOutputTokens * rate.output) *
    FREE_TIER_BUDGET.preflightBufferMultiplier / 1_000_000);
  if (!Number.isSafeInteger(neurons) || neurons < 1) throw new Error("Invalid neuron reservation");
  return neurons;
}

export interface WorkersAICallAccounting {
  callId: string;
  actorId?: string;
  traceId: string;
  runId: string;
  policyVersion: string;
  provider: string;
  sourceClass: string;
  model: string;
  utcDayKey: string;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  estimatedNeuronsUsed: number | null;
  dailyNeuronsCumulative: number;
  dailyNeuronLimit: number;
  billedCostUsd: number | null;
  accountingBasis: string;
  reconciledCostUsd: number | null;
  reconciledAt: string | null;
  displayLabel: string;
  hideInUi: boolean;
}

/** Atomic admission and operation fencing across all isolates using this D1 database. */
export class WorkersAINeuronLedger {
  constructor(private readonly db: D1Database) {}

  async reserve(operationId: string, utcDay: string, neurons: number, limit: number = FREE_TIER_BUDGET.dailyFreeNeuronLimit): Promise<boolean> {
    if (!operationId.trim() || operationId.length > 200 || !/^\d{4}-\d{2}-\d{2}$/.test(utcDay) ||
        !Number.isSafeInteger(limit) || limit < 1 || limit > FREE_TIER_BUDGET.dailyFreeNeuronLimit ||
        !Number.isSafeInteger(neurons) || neurons < 1 || neurons > limit) {
      throw new Error("Invalid neuron reservation");
    }
    const result = await this.db.prepare(`INSERT OR IGNORE INTO workers_ai_neuron_reservations (operation_id, utc_day, neurons)
      SELECT ?, ?, ? WHERE COALESCE((SELECT SUM(neurons) FROM workers_ai_neuron_reservations WHERE utc_day = ?), 0) + ? <= ?`)
      .bind(operationId, utcDay, neurons, utcDay, neurons, limit).run();
    return result.meta.changes === 1;
  }

  async insertAccountingRecord(record: WorkersAICallAccounting): Promise<void> {
    for (const value of [record.billedCostUsd, record.reconciledCostUsd]) {
      if (value !== null && (!Number.isFinite(value) || value < 0)) throw new Error("Invalid accounting cost");
    }
    await this.db.prepare(`INSERT INTO beemax_call_accounting (
      call_id, actor_id, trace_id, run_id, policy_version, provider, source_class, model, utc_day_key,
      prompt_tokens, completion_tokens, total_tokens, estimated_neurons_used, daily_neurons_cumulative,
      daily_neuron_limit, billed_cost_usd, accounting_basis, reconciled_cost_usd, reconciled_at,
      display_label, hide_in_ui, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(record.callId, record.actorId ?? null, record.traceId, record.runId, record.policyVersion, record.provider,
        record.sourceClass, record.model, record.utcDayKey, record.promptTokens, record.completionTokens,
        record.totalTokens, record.estimatedNeuronsUsed, record.dailyNeuronsCumulative, record.dailyNeuronLimit,
        record.billedCostUsd, record.accountingBasis, record.reconciledCostUsd, record.reconciledAt,
        record.displayLabel, record.hideInUi ? 1 : 0, new Date().toISOString()).run();
  }

  async used(utcDay: string): Promise<number> {
    const result = await this.db.prepare("SELECT COALESCE(SUM(neurons), 0) AS used FROM workers_ai_neuron_reservations WHERE utc_day = ?")
      .bind(utcDay).first<{ used: number }>();
    return result?.used ?? 0;
  }
}
