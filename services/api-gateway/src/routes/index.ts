import { sportsRouter } from "./sports.js";
import { GatewayError, newRouter } from "./shared.js";
import { knowledgeRouter } from "./knowledge.js";
import { modulesRouter } from "./modules.js";
import { domainsRouter } from "./domains.js";
import { icvsRouter } from "./icvs.js";
import { simulationsRouter } from "./simulations.js";
import { runtimeRouter } from "./runtime.js";
import { assetsRouter } from "./assets.js";
import { eventsRouter } from "./events.js";
import { messagesRouter } from "./messages.js";
import { provenanceRouter } from "./provenance.js";
import { architectRouter } from "./architect.js";

export const gateway = newRouter();
gateway.route("/api/sports", sportsRouter);
for (const path of ["/api/topology", "/api/topology/"]) {
  gateway.get(path, (c) => c.env.services.architect.topology());
  gateway.all(path, (c) => c.json({ error: "Method not allowed" }, 405));
}
gateway.route("/api/knowledge", knowledgeRouter);
gateway.route("/api/modules", modulesRouter);
gateway.route("/api/domains", domainsRouter);
gateway.route("/api/icvs", icvsRouter);
gateway.route("/api/simulations", simulationsRouter);
gateway.route("/api/runtime", runtimeRouter);
gateway.route("/api/assets", assetsRouter);
gateway.route("/api/events", eventsRouter);
gateway.route("/api/messages", messagesRouter);
gateway.route("/api/provenance", provenanceRouter);
gateway.route("/api/architect", architectRouter);

// Let the existing Worker error boundary produce the standard generic 500.
gateway.onError((error, c) => {
  if (error instanceof GatewayError) return c.json({ error: error.message }, error.status);
  throw error;
});

export function isGatewayPath(path: string): boolean {
  return path === "/api/sports/games" || /^\/api\/topology\/?$/.test(path) || /^\/api\/(?:knowledge|modules|domains|icvs|simulations|assets|events|messages|provenance|architect)(?:\/|$)/.test(path) ||
    /^\/api\/runtime\/(?:status|health|events|icvs)\/?$/.test(path);
}
