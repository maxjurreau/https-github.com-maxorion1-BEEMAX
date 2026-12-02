import type { Env } from "../types";

/** Demo is the default; only an explicit deployment setting enables customer flows. */
export function marketplaceConfig(env: Env) {
  const demoMode = env.MARKETPLACE_DEMO_MODE !== "false";
  return {
    demoMode,
    customerAuthEnabled: !demoMode,
    allowPurchases: !demoMode,
    allowDownloads: !demoMode,
    allowLibraries: !demoMode,
  };
}
