import { getModule, listModules } from "../modules/catalog.js";
import { newRouter } from "./shared.js";

export const modulesRouter = newRouter();
modulesRouter.get("/", (c) => c.json(listModules()));
modulesRouter.get("/:id", (c) => {
  const id = c.req.param("id");
  if (!id.trim() || id.length > 120 || /[\u0000-\u001f]/.test(id))
    return c.json({ error: "Invalid module ID" }, 400);
  const module = getModule(id);
  return module ? c.json(module) : c.json({ error: "Module not found" }, 404);
});
modulesRouter.all("/", (c) => c.json({ error: "Method not allowed" }, 405));
modulesRouter.all("/:id", (c) => c.json({ error: "Method not allowed" }, 405));
