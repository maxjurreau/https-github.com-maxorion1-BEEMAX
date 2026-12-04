import { describe, expect, it, vi } from "vitest";
import { WorkersAIProvider } from "../src/bemax/providers/workers-ai.js";

const accountId = "a".repeat(32);
const request = { model: "@cf/openai/gpt-oss-20b", messages: [{ role: "user" as const, content: "hello" }], maxTokens: 100 };

describe("Workers AI provider", () => {
  it("uses the OpenAI-compatible Cloudflare endpoint and returns usage", async () => {
    const send = vi.fn(async (url: string, init: RequestInit) => {
      // Use the real Workers Request constructor to validate fetch options without an outbound call.
      expect(new Request(url, init).redirect).toBe("manual");
      return Response.json({ model: request.model, choices: [{ message: { content: "Hello" } }],
        usage: { prompt_tokens: 4, completion_tokens: 2 } });
    });
    const result = await new WorkersAIProvider(accountId, "synthetic-token", send as unknown as typeof fetch).generate(request);
    expect(result).toEqual({ provider: "workers-ai", model: request.model, text: "Hello", usage: { inputTokens: 4, outputTokens: 2 } });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`);
    expect(init.headers).toMatchObject({ Authorization: "Bearer synthetic-token" });
    expect(init.redirect).toBe("manual");
    expect(JSON.parse(init.body as string)).toEqual({ model: request.model, messages: request.messages, max_tokens: 100 });
  });

  it("rejects redirects without sending credentials to the destination", async () => {
    const send = vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.redirect).toBe("manual");
      return new Response(null, { status: 302, headers: { Location: "https://other.example/" } });
    });
    await expect(new WorkersAIProvider(accountId, "synthetic-token", send as unknown as typeof fetch).generate(request))
      .rejects.toThrow("Provider request failed (302)");
    expect(send).toHaveBeenCalledOnce();
  });

  it("rejects oversized provider responses", async () => {
    const send = vi.fn(async () => Response.json({ payload: "x".repeat(70_000) }));
    await expect(new WorkersAIProvider(accountId, "synthetic-token", send as unknown as typeof fetch).generate(request))
      .rejects.toThrow("response too large");
  });

  it("rejects missing credentials and hides provider response details", async () => {
    expect(() => new WorkersAIProvider("invalid", "synthetic-token")).toThrow("credentials are not configured");
    expect(() => new WorkersAIProvider(accountId, " ")).toThrow("credentials are not configured");
    const send = vi.fn(async () => Response.json({ error: "private upstream detail" }, { status: 403 }));
    await expect(new WorkersAIProvider(accountId, "synthetic-token", send as unknown as typeof fetch).generate(request))
      .rejects.toThrow("Provider request failed (403)");
  });
});
