import { newRouter, unavailable } from "./shared.js";

export const knowledgeRouter = newRouter();
knowledgeRouter.get("/search", (c) => c.env.services.knowledge
  ? c.env.services.knowledge.search() : c.json(unavailable("Knowledge search"), 503));
knowledgeRouter.get("/sources", (c) => c.env.services.knowledge
  ? c.env.services.knowledge.sources() : c.json(unavailable("Knowledge sources"), 503));
knowledgeRouter.post("/index", (c) => c.json(unavailable("Knowledge indexing"), 503));
knowledgeRouter.post("/verify", (c) => c.json(unavailable("Knowledge verification"), 503));
for (const path of ["/search", "/sources", "/index", "/verify"])
  knowledgeRouter.all(path, (c) => c.json({ error: "Method not allowed" }, 405));
