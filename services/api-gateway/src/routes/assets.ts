import { newRouter, readObject, unavailable } from "./shared.js";

export const assetsRouter = newRouter();
assetsRouter.get("/", async (c) => c.env.services.assets
  ? c.json(await c.env.services.assets.list()) : c.json(unavailable("Asset"), 503));
assetsRouter.post("/", async (c) => {
  const service = c.env.services.assets;
  if (!service) return c.json(unavailable("Asset"), 503);
  return c.json(await service.create(await readObject(c.req.raw)), 201);
});
assetsRouter.all("/", (c) => c.json({ error: "Method not allowed" }, 405));
