import type { KernelEvent } from "../../../../max-core/events/EventBus.js";
import { newRouter, readEnvelope, unavailable } from "./shared.js";

export const eventsRouter = newRouter();
eventsRouter.get("/", (c) => c.json(unavailable("Event history"), 503));
eventsRouter.post("/", async (c) => {
  if (!c.env.services.events) return c.json(unavailable("Event"), 503);
  const data = await readEnvelope(c.req.raw, ["id", "type", "source"]);
  const event = { id: data.id, type: data.type, source: data.source, timestamp: data.timestamp, payload: data.payload } as KernelEvent;
  return c.json(await c.env.services.events.publish(event));
});
eventsRouter.all("/", (c) => c.json({ error: "Method not allowed" }, 405));
