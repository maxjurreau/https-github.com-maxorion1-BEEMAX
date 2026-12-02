import { describe, expect, it, vi } from "vitest";
import { BemaxReasoningAdapter, createBemaxReasoningAdapterFromEnv, ReasoningProviderError } from "../src/bemax/providers/reasoning-adapter";

const accountId = "a".repeat(32);
const lineage = { traceId: "trace-1", runId: "run-1", policyVersion: "policy-v1", artifactHash: "sha256:abc" };
const request = { messages: [{ role: "user" as const, content: "Hello" }], lineage };
const result = { id: "reply-1", choices: [{ message: { content: '{"ok":true}' } }],
  usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 } };

describe("reasoning transport", () => {
  it("calls the selected Workers AI model with lineage and fail-fast capacity", async () => {
    const send = vi.fn(async (_url: string, _init: RequestInit) => Response.json(result));
    const adapter = createBemaxReasoningAdapterFromEnv({ BEEMAX_REASONING_PROVIDER: "workers-ai",
      CLOUDFLARE_ACCOUNT_ID: accountId, CLOUDFLARE_API_TOKEN: "test-token" }, send as typeof fetch);
    const output = await adapter.complete({ ...request, responseFormatJson: true });
    const [url, init] = send.mock.calls[0];
    expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`);
    expect(init.redirect).toBe("manual");
    expect(init.headers).toMatchObject({ Authorization: "Bearer test-token", "X-Policy-Version": "policy-v1" });
    expect(JSON.parse(init.body as string)).toMatchObject({ model: "@cf/openai/gpt-oss-20b", messages: request.messages,
      options: { rejectIfBusy: true }, response_format: { type: "json_object" }, stream: false });
    expect(output).toMatchObject({ provider: "workers-ai", sourceClass: "temporary-serverless", lineage,
      content: '{"ok":true}', usage: { promptTokens: 4, completionTokens: 2, totalTokens: 6 },
      provenance: { provider: "workers-ai-temp", policy_version: "policy-v1", training_eligible: false } });
  });

  it("uses the vLLM endpoint and forwards extension fields and priority without changing core fields", async () => {
    const send = vi.fn(async (_url: string, _init: RequestInit) => Response.json(result));
    const adapter = new BemaxReasoningAdapter({ kind: "vllm", baseUrl: "https://model.example.org/v1/",
      defaultModel: "owned-model", apiKey: "local-test-key", defaultExtraBody: { top_k: 20 } }, send as typeof fetch);
    const response = await adapter.complete({ ...request, vllmExtraBody: { min_p: 0.1 }, vllmPriority: 2 });
    const [url, init] = send.mock.calls[0];
    expect(url).toBe("https://model.example.org/v1/chat/completions");
    expect(JSON.parse(init.body as string)).toMatchObject({ model: "owned-model", top_k: 20, min_p: 0.1, priority: 2 });
    expect(response).toMatchObject({ provider: "vllm", sourceClass: "sovereign-self-hosted", lineage });
    await expect(adapter.complete({ ...request, vllmExtraBody: { model: "other" } })).rejects.toThrow("cannot override");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("requires explicit provider selection and prevents credential forwarding to unsafe URLs", async () => {
    expect(() => createBemaxReasoningAdapterFromEnv({})).toThrow("explicit");
    expect(() => createBemaxReasoningAdapterFromEnv({ BEEMAX_REASONING_PROVIDER: "vllm" })).toThrow("VLLM_BASE_URL");
    expect(() => new BemaxReasoningAdapter({ kind: "workers-ai", accountId, apiToken: "test",
      defaultModel: "@cf/openai/gpt-oss-20b", baseUrl: "https://bad.example.org/v1" })).toThrow();
    expect(() => new BemaxReasoningAdapter({ kind: "vllm", baseUrl: "http://public.example.org", defaultModel: "m" })).toThrow();
    expect(() => new BemaxReasoningAdapter({ kind: "vllm", baseUrl: "http://127.0.0.1:8000", defaultModel: "m" })).toThrow();
    expect(() => createBemaxReasoningAdapterFromEnv({ BEEMAX_REASONING_PROVIDER: "vllm", VLLM_BASE_URL: "http://127.0.0.1:8000", ENVIRONMENT: "development" })).not.toThrow();
  });

  it("rejects invalid lineage and times out an unavailable provider without suggesting a retry", async () => {
    const send = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new Error("private network detail")));
    }));
    const adapter = new BemaxReasoningAdapter({ kind: "workers-ai", accountId, apiToken: "test-token",
      defaultModel: "@cf/openai/gpt-oss-20b" }, send as typeof fetch);
    await expect(adapter.complete({ ...request, lineage: { ...lineage, traceId: "bad\r\nheader" } })).rejects.toThrow("Invalid reasoning request");
    expect(send).not.toHaveBeenCalled();
    await expect(adapter.complete({ ...request, timeoutMs: 100 })).rejects.toMatchObject({
      message: "Reasoning provider timed out", retryable: false,
    });
  });

  it("redacts failure bodies, avoids unsafe retry advice and validates JSON output", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce(new Response("provider secret details", { status: 429 }))
      .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: "not JSON" } }] }));
    const adapter = new BemaxReasoningAdapter({ kind: "workers-ai", accountId, apiToken: "test-token",
      defaultModel: "@cf/openai/gpt-oss-20b" }, send);
    let error: unknown;
    try { await adapter.complete(request); } catch (caught) { error = caught; }
    expect(error).toBeInstanceOf(ReasoningProviderError);
    expect(error).toMatchObject({ status: 429, retryable: false });
    expect(JSON.stringify(error)).not.toContain("provider secret details");
    await expect(adapter.complete({ ...request, responseFormatJson: true })).rejects.toThrow("invalid JSON content");
  });
});
