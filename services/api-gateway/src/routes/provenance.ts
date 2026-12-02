import { GatewayError, newRouter, unavailable } from "./shared.js";

export const provenanceRouter = newRouter();
provenanceRouter.get("/", async (c) => c.env.services.provenanceEvents
  ? c.json(await c.env.services.provenanceEvents.list()) : c.json(unavailable("Provenance history"), 503));
provenanceRouter.get("/:id", async (c) => {
  const id = c.req.param("id");
  const { provenance, provenanceEvents } = c.env.services;
  if (provenance) {
    try { return c.json(await provenance.get(id)); }
    catch (error) { if (!(error instanceof GatewayError) || error.status !== 404 || !provenanceEvents) throw error; }
  }
  if (!provenanceEvents) return c.json(unavailable("Simulation provenance"), 503);
  const event = await provenanceEvents.get(id);
  return event === null ? c.json({ error: "Provenance event not found" }, 404) : c.json(event);
});
provenanceRouter.post("/:id/verify", async (c) => c.env.services.provenance
  ? c.json(await c.env.services.provenance.verify(c.req.param("id"))) : c.json(unavailable("Simulation provenance"), 503));
for (const path of ["/", "/:id", "/:id/verify"])
  provenanceRouter.all(path, (c) => c.json({ error: "Method not allowed" }, 405));
