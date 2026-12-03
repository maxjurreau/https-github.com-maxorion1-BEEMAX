export interface KernelEvent<Payload = unknown> {
  id: string;
  type: string;
  source: string;
  timestamp: number;
  payload: Payload;
}

export type EventHandler = (event: KernelEvent) => Promise<void>;

export interface EventBus {
  publish(event: KernelEvent): Promise<void>;
  subscribe(eventType: string, handler: EventHandler): () => void;
  unsubscribe(eventType: string, handler: EventHandler): void;
}

export class InMemoryEventBus implements EventBus {
  private readonly routes = new Map<string, Map<EventHandler, object>>();

  async publish(event: KernelEvent): Promise<void> {
    const handlers = [...(this.routes.get(event.type)?.keys() ?? [])];
    const results = await Promise.allSettled(handlers.map(async (handler) => handler(event)));
    const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
    if (errors.length) throw new AggregateError(errors, "Kernel event handler failures");
  }

  subscribe(eventType: string, handler: EventHandler): () => void {
    let route = this.routes.get(eventType);
    if (!route) {
      route = new Map();
      this.routes.set(eventType, route);
    }
    const token = route.get(handler) ?? {};
    route.set(handler, token);
    return () => {
      if (this.routes.get(eventType)?.get(handler) === token)
        this.unsubscribe(eventType, handler);
    };
  }

  unsubscribe(eventType: string, handler: EventHandler): void {
    const route = this.routes.get(eventType);
    route?.delete(handler);
    if (!route?.size) this.routes.delete(eventType);
  }
}
