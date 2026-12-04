import { GatewayError, newRouter, readObject, unavailable } from "./shared.js";

export const sportsRouter = newRouter();
sportsRouter.post("/games", async (c) => {
  const create = c.env.services.createSportsMatch;
  if (!create) return c.json(unavailable("Sports runtime"), 503);
  const body = await readObject(c.req.raw);
  function field(key: string): string {
    const value = body[key];
    if (typeof value !== "string" || !value.trim() || value.trim().length > 80)
      throw new GatewayError(400, `${key} must be between 1 and 80 characters`);
    return value.trim();
  }
  const match = { league: field("league"), homeTeam: field("homeTeam"), awayTeam: field("awayTeam") };
  if (match.homeTeam.toLowerCase() === match.awayTeam.toLowerCase())
    throw new GatewayError(400, "Home and away teams must differ");
  c.header("Cache-Control", "no-store");
  return c.json(await create(match), 201);
});
sportsRouter.all("/games", (c) => c.json({ error: "Method not allowed" }, 405));
