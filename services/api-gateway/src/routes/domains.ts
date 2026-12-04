import { newRouter } from "./shared.js";

export const domainsRouter = newRouter();
domainsRouter.get("/", async (c) => c.json(await c.env.services.domains.list()));
domainsRouter.get("/:id", async (c) => {
  const id = c.req.param("id");
  if (!id.trim() || id.length > 120 || /[\u0000-\u001f]/.test(id))
    return c.json({ error: "Invalid domain ID" }, 400);
  const domain = await c.env.services.domains.get(id);
  return domain ? c.json(domain) : c.json({ error: "Domain not found" }, 404);
});

domainsRouter.all("/", (c) => c.json({ error: "Method not allowed" }, 405));
domainsRouter.all("/:id", (c) => c.json({ error: "Method not allowed" }, 405));
