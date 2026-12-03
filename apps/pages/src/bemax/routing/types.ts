export type PortalTarget =
  | "dashboard"
  | "bemax"
  | "marketplace"
  | "products"
  | "governance"
  | "analytics"
  | "forecasting"
  | "runtime"
  | "ecosystem"
  | "institute"
  | "portfolio"
  | "max-sim"
  | "max-sports"
  | "max-games"
  | "topology";

export type PortalIntentType = "navigate" | "query" | "simulate" | "tool";

export interface PortalIntent {
  type: PortalIntentType;
  target: PortalTarget | "";
  confidence: number;
  originalQuery: string;
  parameters?: Record<string, unknown>;
}
