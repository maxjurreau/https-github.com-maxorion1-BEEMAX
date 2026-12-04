import { newRouter, unavailable } from "./shared.js";

export const runtimeRouter = newRouter();
runtimeRouter.get("/status", (c) => c.env.services.runtime.status());
runtimeRouter.get("/health", (c) => c.env.services.runtime.health());
runtimeRouter.get("/events", (c) => c.json(unavailable("Event history"), 503));
runtimeRouter.get("/icvs", async (c) => c.env.services.icvs
  ? c.json(await c.env.services.icvs.list()) : c.json(unavailable("ICV runtime"), 503));

runtimeRouter.all("/status", (c) => c.json({ error: "Method not allowed" }, 405));
runtimeRouter.all("/health", (c) => c.json({ error: "Method not allowed" }, 405));
runtimeRouter.all("/events", (c) => c.json({ error: "Method not allowed" }, 405));
runtimeRouter.all("/icvs", (c) => c.json({ error: "Method not allowed" }, 405));
