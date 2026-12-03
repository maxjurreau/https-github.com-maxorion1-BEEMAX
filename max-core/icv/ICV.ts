import type { KernelContext } from "../runtime/KernelContext.js";

export interface ICV {
  id: string;
  name: string;
  initialize(context: KernelContext): Promise<void>;
  execute(): Promise<void>;
  shutdown(): Promise<void>;
}
