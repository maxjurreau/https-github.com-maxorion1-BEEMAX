import { boundedJson } from "./bemax/web/search.js";

interface ModelGatewayEnv {
  BEEMAX_MODEL_ORIGIN?: string;
  BEEMAX_MODEL_TOKEN?: string;
  ENVIRONMENT?: string;
}
/** Private service binding that sends the approved model request to the configured BEEMAX host. */
export default {
  async fetch(request: Request, env: ModelGatewayEnv): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (request.method !== "POST" || (path !== "/infer" && path !== "/health"))
      return Response.json({ error: "Not found" }, { status: 404 });
    if (!env.BEEMAX_MODEL_ORIGIN || !env.BEEMAX_MODEL_TOKEN)
      return Response.json({ error: "BEEMAX model host is not configured" }, { status: 503 });
    let origin: URL;
    try {
      origin = new URL(env.BEEMAX_MODEL_ORIGIN);
      const local = env.ENVIRONMENT === "development" && origin.protocol === "http:" && origin.hostname === "127.0.0.1";
      if ((!local && origin.protocol !== "https:") || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash)
        throw new Error();
    } catch { return Response.json({ error: "Invalid model host configuration" }, { status: 503 }); }
    try {
      const body = await boundedJson(new Response(request.body), 65536);
      if (!body || typeof body !== "object" || Array.isArray(body) || (body as { providerId?: unknown }).providerId !== "beemax")
        return Response.json({ error: "Invalid model request" }, { status: 400 });
      const response = await fetch(new URL(path, origin), {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.BEEMAX_MODEL_TOKEN}` },
        body: JSON.stringify(body), signal: AbortSignal.timeout(18000), redirect: "manual",
      });
      const data = await boundedJson(response, 65536);
      return Response.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
    } catch { return Response.json({ error: "BEEMAX model host unavailable" }, { status: 503 }); }
  },
};
