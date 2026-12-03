import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import { FREE_TIER_BUDGET, neuronReservation, WorkersAINeuronLedger } from "../src/bemax/providers/workers-ai-budget.js";

const bindings = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[] };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });

describe("Workers AI neuron reservations", () => {
  it("applies migrations without foreign key violations", async () => {
    const result = await bindings.DB.prepare("PRAGMA foreign_key_check").all();
    expect(result.results).toEqual([]);
  });
  it("keeps an unreconciled charge unknown in the accounting record", async () => {
    const ledger = new WorkersAINeuronLedger(bindings.DB);
    const record = {
      callId: "call", traceId: "trace", runId: "run", policyVersion: "v1", provider: "workers-ai",
      sourceClass: "temporary-serverless", model: FREE_TIER_BUDGET.defaultModel, utcDayKey: "2026-12-02",
      promptTokens: null, completionTokens: null, totalTokens: null, estimatedNeuronsUsed: null,
      dailyNeuronsCumulative: 1, dailyNeuronLimit: 9000, billedCostUsd: null,
      accountingBasis: "cloudflare_free_tier_neurons", reconciledCostUsd: null, reconciledAt: null,
      displayLabel: "Estimate", hideInUi: true,
    };
    await ledger.insertAccountingRecord(record);
    await expect(ledger.insertAccountingRecord(record)).rejects.toThrow();
    const row = await bindings.DB.prepare("SELECT billed_cost_usd, reconciled_cost_usd, hide_in_ui FROM beemax_call_accounting WHERE call_id = ?")
      .bind("call").first();
    expect(row).toEqual({ billed_cost_usd: null, reconciled_cost_usd: null, hide_in_ui: 1 });
  });

  it("calculates a buffered reservation and rejects unknown models or unbounded input", () => {
    expect(neuronReservation(FREE_TIER_BUDGET.defaultModel, 1000, 500)).toBe(25);
    expect(() => neuronReservation("unknown", 1000, 500)).toThrow();
    expect(() => neuronReservation(FREE_TIER_BUDGET.defaultModel, Infinity, 500)).toThrow();
  });

  it("atomically limits concurrent requests, fences duplicates, and resets by UTC day", async () => {
    const ledger = new WorkersAINeuronLedger(bindings.DB);
    const outcomes = await Promise.all(Array.from({ length: 20 }, (_, i) => ledger.reserve(`op-${i}`, "2026-12-02", 1000)));
    expect(outcomes.filter(Boolean)).toHaveLength(9);
    expect(await ledger.used("2026-12-02")).toBe(9000);
    const successfulId = `op-${outcomes.findIndex(Boolean)}`;
    expect(await ledger.reserve(successfulId, "2026-12-03", 1)).toBe(false);
    expect(await ledger.reserve("next-day", "2026-12-03", 1000)).toBe(true);
    expect(await ledger.used("2026-12-03")).toBe(1000);
  });
});
