import { boundedJson } from "../web/search.js";
import type { FetchLike, ProviderMessage } from "./provider.js";

export type ReasoningProviderKind = "workers-ai" | "vllm";
export type ChatMessage = ProviderMessage;
export type ChatRole = ChatMessage["role"];
export interface LineageContext { traceId: string; runId: string; policyVersion: string; artifactHash?: string }
export interface ReasoningRequest {
  messages: ChatMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  responseFormatJson?: boolean;
  rejectIfBusy?: boolean;
  vllmExtraBody?: Record<string, unknown>;
  vllmPriority?: number;
  lineage: LineageContext;
  timeoutMs?: number;
}
export interface ReasoningUsage { promptTokens?: number; completionTokens?: number; totalTokens?: number }
export interface ReasoningResponse {
  provider: ReasoningProviderKind;
  /** The self-hosted value identifies the configured route, not proof of weight ownership. */
  sourceClass: "temporary-serverless" | "sovereign-self-hosted";
  model: string;
  content: string;
  latencyMs: number;
  usage?: ReasoningUsage;
  lineage: LineageContext;
  rawId?: string;
  provenance?: { provider: "workers-ai-temp"; policy_version: string; training_eligible: false };
}
export interface WorkersAiProviderConfig {
  kind: "workers-ai"; accountId: string; apiToken: string; defaultModel: string;
  baseUrl?: string; rejectIfBusyDefault?: boolean; timeoutMsDefault?: number;
}
export interface VllmProviderConfig {
  kind: "vllm"; baseUrl: string; apiKey?: string; defaultModel: string;
  defaultExtraBody?: Record<string, unknown>; timeoutMsDefault?: number;
  allowInsecureLoopback?: boolean;
}
export type ReasoningProviderConfig = WorkersAiProviderConfig | VllmProviderConfig;

export class ReasoningProviderError extends Error {
  constructor(message: string, readonly provider: ReasoningProviderKind, readonly status?: number) {
    super(message);
    this.name = "ReasoningProviderError";
  }
  // A failed call may already have been billed. A caller must reconcile before retrying.
  readonly retryable = false;
}

const safeHeaderValue = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9._:-]{1,128}$/.test(value);
const reserved = new Set(["model", "messages", "temperature", "max_tokens", "response_format", "options", "stream", "priority", "request_id", "__proto__", "constructor", "prototype"]);
const tokens = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;

function endpoint(config: ReasoningProviderConfig): string {
  if (config.kind === "workers-ai") {
    if (!/^[a-f0-9]{32}$/i.test(config.accountId) || !config.apiToken.trim()) throw new Error("Workers AI account and token are required");
    const base = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/ai/v1`;
    if (config.baseUrl && config.baseUrl.replace(/\/+$/, "") !== base) throw new Error("Workers AI base URL must match the Cloudflare account endpoint");
    return `${base}/chat/completions`;
  }
  let url: URL;
  try { url = new URL(config.baseUrl); } catch { throw new Error("Invalid vLLM base URL"); }
  const loopback = config.allowInsecureLoopback && url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((!loopback && url.protocol !== "https:") || url.username || url.password || url.search || url.hash) {
    throw new Error("vLLM requires a trusted HTTPS endpoint or explicitly enabled local loopback");
  }
  const base = url.href.replace(/\/+$/, "");
  return `${base.endsWith("/v1") ? base : `${base}/v1`}/chat/completions`;
}

/** Transport only: callers must enforce the Portal budget, idempotency and audit contract. */
export class BemaxReasoningAdapter {
  private readonly url: string;
  constructor(private readonly config: ReasoningProviderConfig, private readonly fetcher: FetchLike = fetch) {
    this.url = endpoint(config);
    if (!config.defaultModel.trim()) throw new Error("A default model is required");
  }
  get provider(): ReasoningProviderKind { return this.config.kind; }

  async complete(req: ReasoningRequest): Promise<ReasoningResponse> {
    const model = req.model ?? this.config.defaultModel;
    const timeoutMs = req.timeoutMs ?? this.config.timeoutMsDefault ?? 18000;
    if (typeof model !== "string" || !model.trim() || model.length > 200 ||
        (this.provider === "workers-ai" && !/^@cf\/[a-z0-9][a-z0-9._/-]*$/i.test(model)) ||
        !Array.isArray(req.messages) || !req.messages.length || req.messages.length > 100 ||
        req.messages.some((m) => !m || !["system", "user", "assistant"].includes(m.role) || typeof m.content !== "string" || m.content.length > 100_000) ||
        !req.lineage || !safeHeaderValue(req.lineage.traceId) || !safeHeaderValue(req.lineage.runId) ||
        !safeHeaderValue(req.lineage.policyVersion) || (req.lineage.artifactHash !== undefined && !safeHeaderValue(req.lineage.artifactHash)) ||
        !Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000 ||
        (req.maxTokens !== undefined && (!Number.isSafeInteger(req.maxTokens) || req.maxTokens < 1 || req.maxTokens > 2048)) ||
        (req.temperature !== undefined && (!Number.isFinite(req.temperature) || req.temperature < 0 || req.temperature > 2))) {
      throw new Error("Invalid reasoning request");
    }
    if ((this.provider === "workers-ai" && (req.vllmExtraBody !== undefined || req.vllmPriority !== undefined)) ||
        (this.provider === "vllm" && req.rejectIfBusy !== undefined) ||
        (req.vllmPriority !== undefined && !Number.isSafeInteger(req.vllmPriority))) throw new Error("Invalid provider-specific options");

    const headers: Record<string, string> = { "Content-Type": "application/json", "X-Trace-Id": req.lineage.traceId,
      "X-Run-Id": req.lineage.runId, "X-Policy-Version": req.lineage.policyVersion };
    if (req.lineage.artifactHash) headers["X-Artifact-Hash"] = req.lineage.artifactHash;
    const key = this.config.kind === "workers-ai" ? this.config.apiToken : this.config.apiKey;
    if (key) headers.Authorization = `Bearer ${key}`;
    const payload: Record<string, unknown> = { model, messages: req.messages, max_tokens: req.maxTokens ?? 512, stream: false };
    if (req.temperature !== undefined) payload.temperature = req.temperature;
    if (req.responseFormatJson) payload.response_format = { type: "json_object" };
    if (this.config.kind === "workers-ai") {
      const busy = req.rejectIfBusy ?? this.config.rejectIfBusyDefault;
      if (busy !== undefined) payload.options = { rejectIfBusy: busy };
    } else {
      const extras = { ...this.config.defaultExtraBody, ...req.vllmExtraBody };
      if (Object.keys(extras).some((key) => reserved.has(key))) throw new Error("vLLM extra fields cannot override request controls");
      Object.assign(payload, extras);
      if (req.vllmPriority !== undefined) payload.priority = req.vllmPriority;
    }

    const started = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await this.fetcher(this.url, { method: "POST", headers, body: JSON.stringify(payload),
        redirect: "manual", signal: controller.signal });
      if (!response.ok) throw new ReasoningProviderError(`Reasoning provider request failed (${response.status})`, this.provider, response.status);
      let result: unknown;
      try { result = await boundedJson(response, 65536); } catch { throw new ReasoningProviderError("Reasoning provider returned invalid JSON", this.provider); }
      const data = result && typeof result === "object" && !Array.isArray(result) ? result as Record<string, unknown> : {};
      const first = Array.isArray(data.choices) ? data.choices[0] as { message?: { content?: unknown } } | undefined : undefined;
      const content = first?.message?.content;
      if (typeof content !== "string" || !content.trim()) throw new ReasoningProviderError("Reasoning provider returned empty content", this.provider);
      if (req.responseFormatJson) {
        try { const parsed: unknown = JSON.parse(content); if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(); }
        catch { throw new ReasoningProviderError("Reasoning provider returned invalid JSON content", this.provider); }
      }
      const rawUsage = data.usage && typeof data.usage === "object" && !Array.isArray(data.usage) ? data.usage as Record<string, unknown> : undefined;
      return { provider: this.provider, sourceClass: this.provider === "workers-ai" ? "temporary-serverless" : "sovereign-self-hosted",
        model, content, latencyMs: Math.round(performance.now() - started), lineage: { ...req.lineage },
        ...(this.provider === "workers-ai" ? { provenance: { provider: "workers-ai-temp" as const,
          policy_version: req.lineage.policyVersion, training_eligible: false as const } } : {}),
        ...(rawUsage ? { usage: { promptTokens: tokens(rawUsage.prompt_tokens), completionTokens: tokens(rawUsage.completion_tokens), totalTokens: tokens(rawUsage.total_tokens) } } : {}),
        ...(typeof data.id === "string" && data.id.length <= 200 ? { rawId: data.id } : {}) };
    } catch (error) {
      if (error instanceof ReasoningProviderError) throw error;
      throw new ReasoningProviderError(controller.signal.aborted ? "Reasoning provider timed out" : "Reasoning provider network error", this.provider);
    } finally { clearTimeout(timer); }
  }
}

export interface EnvLike {
  BEEMAX_REASONING_PROVIDER?: string; BEEMAX_REASONING_MODEL?: string;
  CLOUDFLARE_ACCOUNT_ID?: string; CLOUDFLARE_API_TOKEN?: string;
  VLLM_BASE_URL?: string; VLLM_API_KEY?: string; ENVIRONMENT?: string;
}
export function createBemaxReasoningAdapterFromEnv(env: EnvLike, fetcher?: FetchLike): BemaxReasoningAdapter {
  if (env.BEEMAX_REASONING_PROVIDER === "vllm") {
    if (!env.VLLM_BASE_URL) throw new Error("VLLM_BASE_URL is required");
    return new BemaxReasoningAdapter({ kind: "vllm", baseUrl: env.VLLM_BASE_URL, apiKey: env.VLLM_API_KEY,
      defaultModel: env.BEEMAX_REASONING_MODEL ?? "bemax-8b-instruct", allowInsecureLoopback: env.ENVIRONMENT === "development" }, fetcher);
  }
  if (env.BEEMAX_REASONING_PROVIDER !== "workers-ai") throw new Error("Select an explicit BEEMAX reasoning provider");
  if (!env.CLOUDFLARE_ACCOUNT_ID || !env.CLOUDFLARE_API_TOKEN) throw new Error("Workers AI account and token are required");
  return new BemaxReasoningAdapter({ kind: "workers-ai", accountId: env.CLOUDFLARE_ACCOUNT_ID, apiToken: env.CLOUDFLARE_API_TOKEN,
    defaultModel: env.BEEMAX_REASONING_MODEL ?? "@cf/openai/gpt-oss-20b", rejectIfBusyDefault: true }, fetcher);
}
