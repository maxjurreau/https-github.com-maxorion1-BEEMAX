import { UniverseObject } from "../../../../max-core/objects/UniverseObject.js";
import type { Identity } from "../../../../max-core/identity/Identity.js";
import type { Kernel } from "../../../../max-core/runtime/index.js";
import type { KernelEvent } from "../../../../max-core/events/EventBus.js";
import type { KernelMessage } from "../../../../max-core/messages/MessageRouter.js";
import { GatewayError } from "../routes/shared.js";

class AssetObject extends UniverseObject {
  constructor(identity: Identity, data: Record<string, unknown>) {
    super(identity);
    this.state = data;
  }
}

/** Adapts one host-owned kernel. Suitable only when its lifecycle and isolation are managed by the host. */
export function kernelServices(kernel: Kernel) {
  const requireIcv = (id: string) => {
    const icv = kernel.icvs.get(id);
    if (!icv) throw new GatewayError(404, "ICV not found");
    return { name: icv.name, ...kernel.runtime.status(id) };
  };
  return {
    assets: {
      async list() {
        return kernel.objects.list().filter((object) => object.identity.type === "asset").map((object) => object.toJSON());
      },
      async create(data: Record<string, unknown>) {
        if (kernel.objects.list().length >= 1000) throw new GatewayError(409, "Object capacity reached");
        const object = new AssetObject(kernel.identities.create("asset"), data);
        const result = object.toJSON();
        kernel.objects.register(object);
        return result;
      },
    },
    icvs: {
      async list() { return kernel.icvs.list().map(({ id }) => requireIcv(id)); },
      async get(id: string) { return requireIcv(id); },
      async start(id: string) { requireIcv(id); await kernel.runtime.start(id); return requireIcv(id); },
      async stop(id: string) { requireIcv(id); await kernel.runtime.stop(id); return requireIcv(id); },
      async restart(id: string) { requireIcv(id); await kernel.runtime.restart(id); return requireIcv(id); },
    },
    events: {
      async publish(event: KernelEvent) {
        await kernel.events.publish(event);
        return { accepted: true };
      },
    },
    messages: {
      async send(message: KernelMessage) {
        await kernel.messages.send(message);
        return { sent: true };
      },
    },
  };
}
