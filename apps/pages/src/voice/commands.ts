import type { PortalTarget } from "../bemax/routing/types";

const commands: Record<string, PortalTarget> = {
  "open max sports": "max-sports",
  "open max games": "max-games",
  "show runtime": "runtime",
  "show topology": "topology",
};

/** Only exact, non-mutating commands execute directly from a final transcript. */
export function spokenNavigation(text: string): PortalTarget | undefined {
  const normalized = text.toLowerCase().trim().replace(/[.!?]+$/g, "").replace(/[-\s]+/g, " ");
  return Object.hasOwn(commands, normalized) ? commands[normalized] : undefined;
}
