import type { NavigateFunction } from "react-router-dom";
import { PortalRegistry } from "./registry";
import type { PortalTarget } from "./types";

export function routePortalIntent(target: PortalTarget, navigate: NavigateFunction): boolean {
  const route = PortalRegistry[target];
  if (!route) return false;
  navigate(route.path);
  return true;
}
