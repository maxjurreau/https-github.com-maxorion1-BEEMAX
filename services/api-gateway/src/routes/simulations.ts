import { GatewayError, newRouter, readObject, unavailable } from "./shared.js";

export const simulationsRouter = newRouter();
simulationsRouter.get("/", async (c) => c.env.services.simulations
  ? c.json(await c.env.services.simulations.list()) : c.json(unavailable("Simulation"), 503));
simulationsRouter.post("/", async (c) => {
  const service = c.env.services.simulations;
  if (!service) return c.json(unavailable("Simulation"), 503);
  const body = await readObject(c.req.raw);
  if (typeof body.modelId !== "string" || !body.modelId.trim() || body.modelId.length > 120)
    throw new GatewayError(400, "A modelId of 1–120 characters is required");
  return c.json(await service.create(body.modelId), 201);
});
simulationsRouter.get("/:id", async (c) => c.env.services.simulations
  ? c.json(await c.env.services.simulations.get(c.req.param("id"))) : c.json(unavailable("Simulation"), 503));
simulationsRouter.post("/:id/advance", async (c) => {
  const service = c.env.services.simulations;
  if (!service) return c.json(unavailable("Simulation"), 503);
  const body = await readObject(c.req.raw);
  if (!body.inputs || typeof body.inputs !== "object" || Array.isArray(body.inputs))
    throw new GatewayError(400, "Expected an inputs object");
  return c.json(await service.advance(c.req.param("id"), body.inputs as Record<string, unknown>));
});
simulationsRouter.post("/:id/replay", async (c) => c.env.services.simulations
  ? c.json(await c.env.services.simulations.replay(c.req.param("id"))) : c.json(unavailable("Simulation"), 503));
for (const path of ["/", "/:id", "/:id/advance", "/:id/replay"])
  simulationsRouter.all(path, (c) => c.json({ error: "Method not allowed" }, 405));
