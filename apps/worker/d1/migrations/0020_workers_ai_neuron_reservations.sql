-- Reservations are retained even when an upstream request times out: it may have been billed.
CREATE TABLE workers_ai_neuron_reservations (
  operation_id TEXT PRIMARY KEY,
  utc_day TEXT NOT NULL,
  neurons INTEGER NOT NULL CHECK (neurons > 0)
);
CREATE INDEX workers_ai_neuron_reservations_day ON workers_ai_neuron_reservations(utc_day);

-- A NULL charge means that the provider bill has not been reconciled.
CREATE TABLE beemax_call_accounting (
  call_id TEXT PRIMARY KEY,
  actor_id TEXT,
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'completed', 'uncertain')),
  latency_ms INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  trace_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  provider TEXT NOT NULL,
  source_class TEXT NOT NULL,
  model TEXT NOT NULL,
  utc_day_key TEXT NOT NULL,
  prompt_tokens INTEGER CHECK (prompt_tokens IS NULL OR prompt_tokens >= 0),
  completion_tokens INTEGER CHECK (completion_tokens IS NULL OR completion_tokens >= 0),
  total_tokens INTEGER CHECK (total_tokens IS NULL OR total_tokens >= 0),
  estimated_neurons_used INTEGER CHECK (estimated_neurons_used IS NULL OR estimated_neurons_used >= 0),
  daily_neurons_cumulative INTEGER NOT NULL CHECK (daily_neurons_cumulative >= 0),
  daily_neuron_limit INTEGER NOT NULL CHECK (daily_neuron_limit > 0),
  billed_cost_usd REAL CHECK (billed_cost_usd IS NULL OR billed_cost_usd >= 0),
  accounting_basis TEXT NOT NULL,
  reconciled_cost_usd REAL CHECK (reconciled_cost_usd IS NULL OR reconciled_cost_usd >= 0),
  reconciled_at TEXT,
  display_label TEXT NOT NULL,
  hide_in_ui INTEGER NOT NULL DEFAULT 1 CHECK (hide_in_ui IN (0, 1)),
  created_at TEXT NOT NULL
);
CREATE INDEX beemax_call_accounting_day ON beemax_call_accounting (utc_day_key, created_at);
CREATE INDEX beemax_call_accounting_trace ON beemax_call_accounting (trace_id, run_id);
