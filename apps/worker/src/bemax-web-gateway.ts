import { boundedJson, publicWebUrl } from "./bemax/web/search.js";

interface SearchEnv { BRAVE_SEARCH_API_KEY?: string; BROWSER?: Pick<BrowserRun, "quickAction"> }
// Workers Free allows one Browser Run Quick Action every 10 seconds per account.
const MAX_READ_PAGES = 1;
const MAX_PAGE_CHARS = 4000;

function selectPageText(content: string, query: string): string {
  if (content.length <= MAX_PAGE_CHARS) return content;
  const terms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])].slice(0, 20);
  const chunks: { text: string; index: number; score: number }[] = [];
  for (let i = 0; i < content.length; i += 800) {
    const text = content.slice(i, i + 800);
    const lower = text.toLowerCase();
    chunks.push({ text, index: i, score: terms.reduce((score, term) => score + (lower.includes(term) ? 1 : 0), 0) });
  }
  return chunks.sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 4).sort((a, b) => a.index - b.index).map((chunk) => chunk.text).join("\n\n");
}

async function readPage(browser: Pick<BrowserRun, "quickAction">, url: string, query: string) {
  try {
    const target = new URL(url);
    target.hash = "";
    url = target.href;
    // Allow only this exact document request: no redirects, scripts, or subresources.
    const escaped = url.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    const response = await browser.quickAction("markdown", {
      url,
      allowRequestPattern: [`/^${escaped}$/`],
      allowResourceTypes: ["document"],
      setJavaScriptEnabled: false,
      gotoOptions: { waitUntil: "domcontentloaded", timeout: 7000 },
      actionTimeout: 7000,
      cacheTTL: 0,
    });
    if (!response.ok) throw new Error("Page read failed");
    const data = await boundedJson(response, 262144);
    if (!data || typeof data !== "object" || (data as { success?: unknown }).success !== true ||
        typeof (data as { result?: unknown }).result !== "string") throw new Error("Invalid page response");
    const content = (data as { result: string }).result.trim();
    if (!content) throw new Error("Page has no readable content");
    return { pageStatus: "read" as const, pageText: selectPageText(content, query), truncated: content.length > MAX_PAGE_CHARS };
  } catch { return { pageStatus: "unavailable" as const }; }
}
/** Private service-binding target for Brave's search index; no browser-facing credentials. */
export default {
  async fetch(request: Request, env: SearchEnv): Promise<Response> {
    const url = new URL(request.url);
    if (!["/search", "/read"].includes(url.pathname) || request.method !== "POST") return Response.json({ error: "Not found" }, { status: 404 });
    const braveKey = env.BRAVE_SEARCH_API_KEY;
    if (url.pathname === "/search" && !braveKey?.trim()) return Response.json({ error: "Web search not configured", code: "BRAVE_SEARCH_NOT_CONFIGURED" }, { status: 503 });
    const length = Number(request.headers.get("Content-Length") ?? 0);
    const limit = url.pathname === "/read" ? 4096 : 2048;
    if (length > limit) return Response.json({ error: "Request too large" }, { status: 413 });
    let payload: unknown;
    try { payload = await boundedJson(new Response(request.body), limit); }
    catch { return Response.json({ error: "Invalid request" }, { status: 400 }); }
    const query = (payload as { query?: unknown })?.query;
    if (url.pathname === "/read") {
      const target = publicWebUrl((payload as { url?: unknown })?.url);
      if (!target || typeof query !== "string" || query.length > 400) return Response.json({ error: "Invalid page request" }, { status: 400 });
      if (!env.BROWSER) return Response.json({ error: "Page reading is not configured", code: "PAGE_READING_NOT_CONFIGURED" }, { status: 503 });
      const page = await readPage(env.BROWSER, target, query);
      if (page.pageStatus !== "read") return Response.json({ error: "Page could not be read", code: "PAGE_READING_UNAVAILABLE" }, { status: 503 });
      return Response.json(page, { headers: { "Cache-Control": "no-store" } });
    }
    if (typeof query !== "string" || !query.trim() || query.length > 400) return Response.json({ error: "Invalid query" }, { status: 400 });
    const upstream = new URL("https://api.search.brave.com/res/v1/web/search");
    upstream.searchParams.set("q", query.trim()); upstream.searchParams.set("count", "5");
    try {
      const response = await fetch(upstream, { headers: { Accept: "application/json", "X-Subscription-Token": braveKey! }, signal: AbortSignal.timeout(8000), redirect: "manual" });
      if (response.status === 401 || response.status === 403) return Response.json({ error: "Web search unavailable", code: "BRAVE_SEARCH_AUTH_FAILED" }, { status: 503 });
      if (!response.ok) throw new Error("Search provider failed");
      const data = await boundedJson(response);
      const candidates = (data as { web?: { results?: unknown } })?.web?.results;
      if (!Array.isArray(candidates)) throw new Error("Invalid provider response");
      const results = candidates.slice(0, 10).flatMap((item: unknown) => {
        if (!item || typeof item !== "object") return [];
        const row = item as Record<string, unknown>; const link = publicWebUrl(row.url);
        if (!link || typeof row.title !== "string" || typeof row.description !== "string") return [];
        return [{ url: link, title: row.title.slice(0, 200), snippet: row.description.slice(0, 1200) }];
      });
      const pages = await Promise.all(results.slice(0, 5).map(async (result, index) => ({
        ...result,
        ...(env.BROWSER && index < MAX_READ_PAGES ? await readPage(env.BROWSER, result.url, query) : { pageStatus: "not_attempted" as const }),
      })));
      return Response.json({ results: pages }, { headers: { "Cache-Control": "no-store" } });
    } catch { return Response.json({ error: "Web search unavailable" }, { status: 503 }); }
  },
};
