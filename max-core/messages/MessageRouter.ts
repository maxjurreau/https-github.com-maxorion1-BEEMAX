export interface KernelMessage<Payload = unknown> {
  id: string;
  from: string;
  to: string;
  action: string;
  payload: Payload;
  timestamp: number;
}

export type MessageHandler = (message: KernelMessage) => Promise<void>;

export interface MessageRouter {
  send(message: KernelMessage): Promise<void>;
  register(recipient: string, handler: MessageHandler): () => void;
}

export class InMemoryMessageRouter implements MessageRouter {
  private readonly routes = new Map<string, { handler: MessageHandler }>();

  async send(message: KernelMessage): Promise<void> {
    const route = this.routes.get(message.to);
    if (!route) throw new Error(`No message handler for ${message.to}`);
    await route.handler(message);
  }

  register(recipient: string, handler: MessageHandler): () => void {
    if (!recipient.trim()) throw new TypeError("Message recipient is required");
    if (this.routes.has(recipient)) throw new Error(`Duplicate message recipient: ${recipient}`);
    const route = { handler };
    this.routes.set(recipient, route);
    return () => {
      if (this.routes.get(recipient) === route) this.routes.delete(recipient);
    };
  }
}
