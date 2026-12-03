import type { KernelMessage } from "../../../../max-core/messages/MessageRouter.js";
import { newRouter, readEnvelope, unavailable } from "./shared.js";

export const messagesRouter = newRouter();
messagesRouter.get("/", (c) => c.json(unavailable("Message history"), 503));
messagesRouter.post("/", async (c) => {
  if (!c.env.services.messages) return c.json(unavailable("Message"), 503);
  const data = await readEnvelope(c.req.raw, ["id", "from", "to", "action"]);
  const message = { id: data.id, from: data.from, to: data.to, action: data.action, timestamp: data.timestamp, payload: data.payload } as KernelMessage;
  return c.json(await c.env.services.messages.send(message));
});
messagesRouter.all("/", (c) => c.json({ error: "Method not allowed" }, 405));
