import type { PortalIntent, PortalTarget } from "./types";

const navigationTargets: Array<{ target: PortalTarget; patterns: RegExp[] }> = [
  { target: "marketplace", patterns: [/\bmarketplace\b/i] },
  { target: "governance", patterns: [/\bgovernance\b/i, /\bgovernance alerts?\b/i] },
  { target: "products", patterns: [/\bproducts?\b/i, /\bicvs?\b/i] },
  { target: "analytics", patterns: [/\banalytics\b/i] },
  { target: "forecasting", patterns: [/\bforecasting\b/i] },
  { target: "runtime", patterns: [/\bruntime\b/i] },
  { target: "ecosystem", patterns: [/\becosystem\b/i] },
  { target: "topology", patterns: [/\btopology\b/i] },
  { target: "institute", patterns: [/\binstitute\b/i] },
  { target: "portfolio", patterns: [/\bportfolio\b/i] },
  { target: "bemax", patterns: [/\bbemax\b/i, /\bbeemax\b/i] },
];

export function parseIntent(query: string): PortalIntent {
  const normalized = query.trim();
  if (/^create (?:a )?(?:football|sports) game[.!?]?$/i.test(normalized))
    return { type: "tool", target: "max-sports", confidence: 1, originalQuery: query };
  const explicitNavigation = /\b(open|show|view|go to|navigate to)\b/i.test(normalized);

  if (/^(?:please\s+)?(?:open|show|view|go to|navigate to)\s+(?:the\s+)?mission control[.!?]*$/i.test(normalized))
    return { type: "navigate", target: "mission-control", confidence: 0.95, originalQuery: query };
  if (/^(?:please\s+)?(?:open|show|view|go to|navigate to)\s+(?:the\s+)?security (?:center|centre)[.!?]*$/i.test(normalized))
    return { type: "navigate", target: "security-center", confidence: 0.95, originalQuery: query };
  if (/^(?:please\s+)?(?:open|show|view|go to|navigate to)\s+(?:the\s+)?governor dashboard[.!?]*$/i.test(normalized))
    return { type: "navigate", target: "governor-dashboard", confidence: 0.95, originalQuery: query };
  if (/^(?:please\s+)?(?:open|show|view|go to|navigate to)\s+(?:the\s+)?ecosystem topology[.!?]*$/i.test(normalized))
    return { type: "navigate", target: "architect", confidence: 0.95, originalQuery: query };

  // Explicitly opening the forecasting workspace is navigation; forecasting tasks are simulation intents.
  if (explicitNavigation && /\bforecasting\b/i.test(normalized)) {
    return { type: "navigate", target: "forecasting", confidence: 0.95, originalQuery: query };
  }
  if (explicitNavigation && /\bmax[ -]sports\b/i.test(normalized))
    return { type: "navigate", target: "max-sports", confidence: 0.95, originalQuery: query };
  if (explicitNavigation && /\bmax[ -]games\b/i.test(normalized))
    return { type: "navigate", target: "max-games", confidence: 0.95, originalQuery: query };
  if (/\b(forecast|simulate|simulation|projection|project|future)\b/i.test(normalized)) {
    return { type: "simulate", target: "max-sim", confidence: 0.95, originalQuery: query };
  }
  if (explicitNavigation) {
    for (const route of navigationTargets) {
      if (route.patterns.some((pattern) => pattern.test(normalized))) {
        return { type: "navigate", target: route.target, confidence: 0.95, originalQuery: query };
      }
    }
  }
  return { type: "query", target: "", confidence: 0.5, originalQuery: query };
}
