import type { Env } from "../../types.js";

export interface WebSource { id: string; title: string; url: string; snippet: string; pageStatus?: "read" | "unavailable" | "not_attempted"; pageText?: string; truncated?: boolean; }

/** Only public HTTPS links are returned; the Worker never fetches arbitrary result URLs. */
export function publicWebUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !url.hostname.includes(".") || url.hostname.endsWith(".") ||
        /^(?:\d+\.)*\d+$/.test(url.hostname) ||
        /(^|\.)(?:localhost|local|internal|test|invalid|example)$/.test(url.hostname)) return undefined;
    return url.href;
  } catch { return undefined; }
}

export async function boundedJson(response: Response, limit = 262144): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Web search response was empty");
  const chunks: Uint8Array[] = []; let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel(); throw new Error("Web search response too large"); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

/** Search is explicitly requested by the user and sent only to the configured binding. */
export async function searchWeb(env: Env, query: string): Promise<WebSource[]> {
  if (!env.BEEMAX_WEB_SEARCH) throw new Error("Web search is not configured. An administrator must set up the Brave Search service and API key. Turn off 'Search the web for answers' to chat without it.");
  const text = query.trim();
  if (!text || text.length > 400) throw new Error("Web search queries must be 1–400 characters");
  let response: Response;
  try {
    response = await env.BEEMAX_WEB_SEARCH.fetch("https://beemax-web.internal/search", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: text }), signal: AbortSignal.timeout(22000),
    });
  } catch { throw new Error("Web search is unavailable. Turn off 'Search the web for answers' to chat without it."); }
  if (!response.ok) {
    let code: unknown;
    if (response.status === 503) {
      try { code = (await boundedJson(response, 2048) as { code?: unknown })?.code; } catch { /* Use the generic error. */ }
    }
    const recovery = "Turn off 'Search the web for answers' to chat without it.";
    if (code === "BRAVE_SEARCH_NOT_CONFIGURED") throw new Error(`Web search needs a Brave Search API key. ${recovery}`);
    if (code === "BRAVE_SEARCH_AUTH_FAILED") throw new Error(`Brave Search rejected the request. Check the search service API key and access. ${recovery}`);
    throw new Error(`Web search is unavailable. ${recovery}`);
  }
  const result = await boundedJson(response);
  if (!result || typeof result !== "object" || !Array.isArray((result as { results?: unknown }).results))
    throw new Error("Invalid web search response");
  const sources: WebSource[] = [];
  for (const item of (result as { results: unknown[] }).results.slice(0, 20)) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>; const url = publicWebUrl(record.url);
    if (!url || typeof record.title !== "string" || !record.title.trim() || typeof record.snippet !== "string") continue;
    const pageStatus = record.pageStatus === "read" && typeof record.pageText === "string" && record.pageText.trim()
      ? "read" : record.pageStatus === "unavailable" ? "unavailable" : "not_attempted";
    sources.push({ id: `web-${sources.length + 1}`, title: record.title.trim().slice(0, 200), url, snippet: record.snippet.trim().slice(0, 1200), pageStatus,
      ...(pageStatus === "read" && typeof record.pageText === "string" ? { pageText: record.pageText.slice(0, 4000), truncated: record.truncated === true || record.pageText.length > 4000 } : {}) });
    if (sources.length === 5) break;
  }
  return sources;
}
