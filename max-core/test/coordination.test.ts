import { describe, expect, it, vi } from "vitest";
import {
  InMemoryEventBus, InMemoryMessageRouter, Kernel,
  type ICV, type KernelContext, type KernelEvent, type KernelMessage,
} from "../index.js";

const game: KernelEvent<{ gameId: string }> = {
  id: "event-1", type: "SPORTS.GAME_COMPLETED", source: "sports",
  timestamp: 100, payload: { gameId: "nba-001" },
};
const request: KernelMessage<{ gameId: string }> = {
  id: "message-1", from: "sports", to: "markets", action: "REQUEST_ODDS",
  timestamp: 100, payload: game.payload,
};

function icv(id: string, hooks: Partial<ICV> = {}): ICV {
  return { id, name: id, async initialize() {}, async shutdown() {}, async execute() {}, ...hooks };
}

describe("kernel coordination", () => {
  it("lets independently registered ICVs broadcast and send through their shared context", async () => {
    const kernel = new Kernel();
    const deliveries: unknown[] = [];
    const spectator = vi.fn(async () => {});
    kernel.messages.register("spectator", spectator);
    kernel.icvs.register(icv("markets", {
      async initialize(context) {
        expect(context.registry).toBe(kernel.objects);
        expect(context.ontology).toBe(kernel.ontology);
        expect(context.runtime).toBe(kernel.runtime);
        const off = context.events.subscribe(game.type, async (event) => {
          deliveries.push(event.payload);
        });
        const unregister = context.messages.register("markets", async (message) => {
          deliveries.push(message.action, message.payload);
        });
        cleanup = () => { off(); unregister(); };
      },
      async shutdown() { cleanup?.(); },
    }));
    let cleanup: (() => void) | undefined;
    let sportsContext: KernelContext;
    const sports = icv("sports", {
      async initialize(context) { sportsContext = context; },
      async execute() {
        await sportsContext.events.publish(game);
        await sportsContext.messages.send(request);
      },
    });
    kernel.icvs.register(sports);
    expect(kernel.runtime.list().map(({ state }) => state)).toEqual(["CREATED", "CREATED"]);
    await kernel.icvs.start("markets");
    await kernel.runtime.start("sports");
    expect(kernel.runtime.status("markets")).toMatchObject({
      state: "RUNNING", startedAt: expect.any(Number),
    });
    await sports.execute();
    expect(deliveries).toEqual([game.payload, "REQUEST_ODDS", request.payload]);
    expect(spectator).not.toHaveBeenCalled();
    await kernel.runtime.restart("markets");
    await sports.execute();
    expect(deliveries).toHaveLength(6);
    await kernel.icvs.stop("markets");
    expect(kernel.runtime.status("markets").state).toBe("STOPPED");
    await kernel.events.publish(game);
    await expect(kernel.messages.send(request)).rejects.toThrow("No message handler");
    expect(deliveries).toHaveLength(6);
  });

  it("records failures, blocks overlapping transitions, and cleans up before retrying", async () => {
    const kernel = new Kernel();
    const initialize = vi.fn(async () => {}).mockRejectedValueOnce(new Error("init failed"));
    const shutdown = vi.fn(async () => {}).mockRejectedValueOnce(new Error("cleanup failed"));
    kernel.icvs.register(icv("worker", { initialize, shutdown }));
    const start = kernel.runtime.start("worker");
    await expect(kernel.runtime.restart("worker")).rejects.toThrow("transitioning");
    await expect(start).rejects.toThrow("init failed");
    expect(kernel.runtime.status("worker").state).toBe("FAILED");

    await expect(kernel.runtime.restart("worker")).rejects.toThrow("cleanup failed");
    expect(kernel.runtime.status("worker").state).toBe("FAILED");
    expect(initialize).toHaveBeenCalledTimes(1);

    await kernel.runtime.restart("worker");
    await kernel.runtime.start("worker");
    expect(initialize).toHaveBeenCalledTimes(2);
    const snapshot = kernel.runtime.status("worker");
    snapshot.state = "FAILED";
    expect(kernel.runtime.status("worker").state).toBe("RUNNING");
    await expect(kernel.runtime.start("missing")).rejects.toThrow("not found");
  });

  it("settles all matching event subscribers before reporting a failure", async () => {
    const bus = new InMemoryEventBus();
    const failure = new Error("subscriber failed");
    bus.subscribe(game.type, () => { throw failure; });
    const listener = vi.fn(async () => {});
    const unrelated = vi.fn(async () => {});
    bus.subscribe("OTHER", unrelated);
    const off = bus.subscribe(game.type, listener);
    await expect(bus.publish(game)).rejects.toMatchObject({ errors: [failure] });
    expect(listener).toHaveBeenCalledOnce();
    expect(unrelated).not.toHaveBeenCalled();
    off();
    await expect(bus.publish(game)).rejects.toThrow("handler failures");
    expect(listener).toHaveBeenCalledOnce();
  });

  it("routes only to a registered recipient and keeps replacement routes intact", async () => {
    const router = new InMemoryMessageRouter();
    const handler = vi.fn(async () => { throw new Error("delivery failed"); });
    const remove = router.register("markets", handler);
    expect(() => router.register("markets", handler)).toThrow("Duplicate");
    remove();
    router.register("markets", handler);
    remove();
    await expect(router.send(request)).rejects.toThrow("delivery failed");
    expect(handler).toHaveBeenCalledWith(request);
  });
});
