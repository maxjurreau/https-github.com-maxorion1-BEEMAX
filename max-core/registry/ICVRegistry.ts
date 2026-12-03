import type { ICV } from "../icv/ICV.js";

export interface ICVRegistry {
  register(icv: ICV): void;
  start(id: string): Promise<void>;
  stop(id: string): Promise<void>;
  get(id: string): ICV | undefined;
  list(): ICV[];
}
