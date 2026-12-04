import { afterEach, describe, expect, it, vi } from "vitest";
import modelGateway from "../src/beemax-model-gateway";
import webGateway from "../src/bemax-web-gateway";

afterEach(() => vi.unstubAllGlobals());

describe("private BEEMAX gateways", () => {
  it("reads an explicitly supplied page without a Brave key and rejects unsafe links", async () => {
    const quickAction = vi.fn(async (_action: string, options: { url: string; allowRequestPattern: string[]; setJavaScriptEnabled: boolean; allowResourceTypes: string[] }) => {
      expect(options.url).toBe("https://news.example.org/story?x=1");
      expect(options.setJavaScriptEnabled).toBe(false);
      expect(options.allowResourceTypes).toEqual(["document"]);
      const allowed = new RegExp(options.allowRequestPattern[0].slice(1, -1));
      expect(allowed.test(options.url)).toBe(true);
      expect(allowed.test("https://news.example.org/other")).toBe(false);
      return Response.json({ success: true, result: "Page text for the reader." });
    });
    const call = (url: string, browser = true) => webGateway.fetch(new Request("https://binding.internal/read", {
      method: "POST", body: JSON.stringify({ url, query: "summarize" }),
    }), browser ? { BROWSER: { quickAction } as unknown as Pick<BrowserRun, "quickAction"> } : {});
    expect(await (await call("https://news.example.org/story?x=1#section")).json()).toMatchObject({ pageStatus: "read", pageText: "Page text for the reader." });
    for (const url of ["https://127.0.0.1/private", "https://service.internal/x", "http://news.example.org/x", "https://user:pass@news.example.org/x"]) expect((await call(url)).status).toBe(400);
    expect(quickAction).toHaveBeenCalledTimes(1);
    expect(await (await call("https://news.example.org/story", false)).json()).toMatchObject({ code: "PAGE_READING_NOT_CONFIGURED" });
    quickAction.mockRejectedValueOnce(new Error("private browser failure"));
    expect(await (await call("https://news.example.org/story")).json()).toMatchObject({ code: "PAGE_READING_UNAVAILABLE" });
  });
  it("reports missing or rejected Brave credentials without exposing upstream errors", async () => {
    const fetchMock = vi.fn(async () => new Response("synthetic-key: upstream detail", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = () => new Request("https://binding.internal/search", { method: "POST", body: JSON.stringify({ query: "hello" }) });
    for (const key of [undefined, "   "]) {
      const response = await webGateway.fetch(request(), { BRAVE_SEARCH_API_KEY: key });
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({ code: "BRAVE_SEARCH_NOT_CONFIGURED" });
    }
    expect(fetchMock).not.toHaveBeenCalled();
    for (const status of [401, 403, 429]) {
      fetchMock.mockResolvedValueOnce(new Response("synthetic-key: upstream detail", { status }));
      const response = await webGateway.fetch(request(), { BRAVE_SEARCH_API_KEY: "synthetic-key" });
      expect(response.status).toBe(503);
      const data = await response.text();
      expect(data).not.toContain("synthetic-key");
      expect(data).not.toContain("upstream detail");
      expect(JSON.parse(data).code).toBe(status === 429 ? undefined : "BRAVE_SEARCH_AUTH_FAILED");
    }
  });
  it("uses the fixed search index and rejects unsafe result links", async () => {
    const fetchMock = vi.fn(async (_url: URL, options: RequestInit) => {
      expect(options.redirect).toBe("manual");
      expect((options.headers as Record<string, string>)["X-Subscription-Token"]).toBe("synthetic-key");
      return Response.json({ web: { results: [
        { title: "Reference", url: "https://news.example.org/story", description: "A snippet" },
        { title: "Private", url: "https://127.0.0.1/private", description: "hidden" },
      ] } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const request = () => new Request("https://binding.internal/search", { method: "POST", body: JSON.stringify({ query: "example question" }) });
    expect((await webGateway.fetch(request(), {})).status).toBe(503);
    const response = await webGateway.fetch(request(), { BRAVE_SEARCH_API_KEY: "synthetic-key" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ results: [{ title: "Reference", url: "https://news.example.org/story", snippet: "A snippet", pageStatus: "not_attempted" }] });
    expect(String(fetchMock.mock.calls[0][0])).toContain("https://api.search.brave.com/res/v1/web/search?");
  });
  it("reads selected search-result pages with a bounded browser and reports failures", async () => {
    const fetchMock = vi.fn(async () => Response.json({ web: { results: [
      { title: "Article", url: "https://news.example.org/article?x=1", description: "Short search excerpt" },
      { title: "Unavailable", url: "https://news.example.org/blocked", description: "Other excerpt" },
      { title: "Private", url: "https://127.0.0.1/private", description: "No access" },
    ] } }));
    vi.stubGlobal("fetch", fetchMock);
    const quickAction = vi.fn(async (action: string, options: { url: string; allowRequestPattern: string[]; setJavaScriptEnabled: boolean; allowResourceTypes: string[] }) => {
      expect(action).toBe("markdown");
      expect(options.setJavaScriptEnabled).toBe(false);
      expect(options.allowResourceTypes).toEqual(["document"]);
      const exact = new RegExp(options.allowRequestPattern[0].slice(1, -1));
      expect(exact.test(options.url)).toBe(true);
      expect(exact.test("https://127.0.0.1/private")).toBe(false);
      expect(exact.test(`${options.url}/other`)).toBe(false);
      return options.url.endsWith("/blocked") ? new Response("blocked", { status: 403 }) : Response.json({ success: true, result: `Page text beyond snippet: ${"x".repeat(5000)} read this relevant passage` });
    });
    const response = await webGateway.fetch(new Request("https://binding.internal/search", { method: "POST", body: JSON.stringify({ query: "read this" }) }),
      { BRAVE_SEARCH_API_KEY: "synthetic-key", BROWSER: { quickAction } as unknown as Pick<BrowserRun, "quickAction"> });
    expect(response.status).toBe(200);
    const data = await response.json() as { results: { pageStatus: string; pageText?: string; truncated?: boolean }[] };
    expect(data.results).toHaveLength(2);
    expect(data.results[0]).toMatchObject({ pageStatus: "read", truncated: true });
    expect(data.results[0].pageText).toContain("Page text beyond snippet");
    expect(data.results[0].pageText).toContain("read this relevant passage");
    expect(data.results[0].pageText!.length).toBeLessThanOrEqual(4000);
    expect(data.results[1].pageStatus).toBe("not_attempted");
    expect(quickAction).toHaveBeenCalledTimes(1);
    quickAction.mockRejectedValueOnce(new Error("Browser Run unavailable"));
    const failed = await webGateway.fetch(new Request("https://binding.internal/search", { method: "POST", body: JSON.stringify({ query: "read this" }) }),
      { BRAVE_SEARCH_API_KEY: "synthetic-key", BROWSER: { quickAction } as unknown as Pick<BrowserRun, "quickAction"> });
    expect((await failed.json() as { results: { pageStatus: string }[] }).results[0].pageStatus).toBe("unavailable");
  });
  it("forwards owned-model calls only to the configured origin without following redirects", async () => {
    const fetchMock = vi.fn(async (_url: URL, options: RequestInit) => {
      expect(options.redirect).toBe("manual");
      expect((options.headers as Record<string, string>).Authorization).toBe("Bearer synthetic-token");
      return Response.json({ providerId: "beemax", operationId: "op", healthy: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    const request = () => new Request("https://binding.internal/health", { method: "POST", body: JSON.stringify({ providerId: "beemax", operationId: "op" }) });
    expect((await modelGateway.fetch(request(), { BEEMAX_MODEL_ORIGIN: "http://public.example.org", BEEMAX_MODEL_TOKEN: "synthetic-token" })).status).toBe(503);
    const response = await modelGateway.fetch(request(), { BEEMAX_MODEL_ORIGIN: "https://model.example.org", BEEMAX_MODEL_TOKEN: "synthetic-token" });
    expect(response.status).toBe(200);
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://model.example.org/health");
  });
});
