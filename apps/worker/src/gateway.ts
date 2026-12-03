import { gateway } from "../../../services/api-gateway/src/index.js";
import type { GatewayServices } from "../../../services/api-gateway/src/index.js";
import { createSportsMatch } from "./icvs/sports/index.js";
import { operationalApi } from "./operations.js";
import { bemaxConsoleApi } from "./routes/bemax-console.js";
import { staffIdentity } from "./access.js";
import { universeApi } from "./universe-api.js";
import type { Env } from "./types.js";

function asGet(request: Request, path: string): Request {
  const url = new URL(request.url);
  url.pathname = path;
  url.search = "";
  return new Request(url, { method: "GET", headers: request.headers });
}

/** Resolve gateway calls using the existing Worker data and access boundary. */
export function gatewayServices(request: Request, env: Env): GatewayServices {
  const existing = async (path: string, route: typeof operationalApi): Promise<Response> =>
    (await route(asGet(request, path), env)) ?? Response.json({ error: "Service unavailable" }, { status: 503 });
  return {
    createSportsMatch,
    knowledge: {
      async search() {
        const url = new URL(request.url);
        url.pathname = "/api/bemax/memory";
        return (await bemaxConsoleApi(new Request(url, { method: "GET", headers: request.headers }), env)) ??
          Response.json({ error: "Knowledge search unavailable" }, { status: 503 });
      },
      async sources() {
        const identity = await staffIdentity(request, env);
        if (!identity) return Response.json({ error: "Staff sign-in required" }, { status: 401 });
        const rows = (await env.DB.prepare(
          "SELECT id,label,created_at AS createdAt FROM bemax_memory_nodes WHERE owner_id = ? AND type = 'evidence' ORDER BY created_at DESC,id DESC LIMIT 101",
        ).bind(identity.id).all()).results;
        return Response.json({ items: rows.slice(0, 100), hasMore: rows.length > 100 }, { headers: { "Cache-Control": "no-store" } });
      },
    },
    domains: {
      async list() {
        const response = await existing("/api/divisions", operationalApi);
        if (!response.ok) throw new Error("Divisions unavailable");
        return response.json();
      },
      async get(id) {
        const row = await env.DB.prepare("SELECT id,name,color FROM divisions WHERE id = ?")
          .bind(id.toLowerCase()).first();
        return row ?? null;
      },
    },
    runtime: {
      status: () => existing("/api/runtime", operationalApi),
      health: () => existing("/api/system-health", operationalApi),
    },
    architect: {
      topology: () => existing("/api/manifold", universeApi),
    },
  };
}

export async function gatewayApi(request: Request, env: Env): Promise<Response> {
  return gateway.fetch(request, { services: gatewayServices(request, env) });
}
