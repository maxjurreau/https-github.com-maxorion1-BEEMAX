import type { Identity } from "../identity/Identity.js";
import { UniverseObject } from "./UniverseObject.js";

export class SportsObject extends UniverseObject {
  constructor(identity: Identity) {
    super(identity);
  }

  get team(): string | undefined {
    const { team } = this.state;
    return typeof team === "string" ? team : undefined;
  }

  set team(value: string) {
    this.state.team = value;
  }
}
