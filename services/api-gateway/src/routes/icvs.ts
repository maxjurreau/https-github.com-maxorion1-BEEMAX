import { newRouter, unavailable } from "./shared.js";

export const icvsRouter = newRouter();
icvsRouter.get("/", async (c) => c.env.services.icvs
  ? c.json(await c.env.services.icvs.list()) : c.json(unavailable("ICV runtime"), 503));
icvsRouter.get("/:id", async (c) => c.env.services.icvs
  ? c.json(await c.env.services.icvs.get(c.req.param("id"))) : c.json(unavailable("ICV runtime"), 503));
icvsRouter.get("/:id/status", async (c) => c.env.services.icvs
  ? c.json(await c.env.services.icvs.get(c.req.param("id"))) : c.json(unavailable("ICV runtime"), 503));
for (const path of ["/", "/:id", "/:id/status", "/:id/start", "/:id/stop", "/:id/restart"])
  icvsRouter.all(path, (c) => c.json({ error: "Method not allowed" }, 405));
