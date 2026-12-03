import { newRouter, unavailable } from "./shared.js";

export const architectRouter = newRouter();
architectRouter.get("/kernel", (c) => c.json(unavailable("Kernel runtime"), 503));
architectRouter.get("/runtime", (c) => c.json(unavailable("ICV runtime"), 503));
architectRouter.get("/topology", (c) => c.env.services.architect.topology());
architectRouter.get("/provenance", (c) => c.json(unavailable("Simulation provenance"), 503));

architectRouter.all("/kernel", (c) => c.json({ error: "Method not allowed" }, 405));
architectRouter.all("/runtime", (c) => c.json({ error: "Method not allowed" }, 405));
architectRouter.all("/topology", (c) => c.json({ error: "Method not allowed" }, 405));
architectRouter.all("/provenance", (c) => c.json({ error: "Method not allowed" }, 405));
