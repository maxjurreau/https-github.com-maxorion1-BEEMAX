import { describe, expect, it } from "vitest";
import { parseIntent } from "../../bemax/routing/intent-parser";
import { PortalRegistry } from "../../bemax/routing/registry";

describe("BEEMAX intent routing", () => {
  it.each(["Forecast Revenue", "Future Marketplace Growth", "Run Projection", "Simulate scenario"])('%s becomes a MAX-SIM intent', (query) => {
    expect(parseIntent(query)).toMatchObject({ type: "simulate", target: "max-sim" });
  });
  it.each([["Open Marketplace", "marketplace"], ["Open Governance", "governance"], ["Open Products", "products"]] as const)("%s resolves to the registered Portal route", (query, target) => {
    const intent = parseIntent(query);
    expect(intent).toMatchObject({ type: "navigate", target });
    expect(PortalRegistry[intent.target as keyof typeof PortalRegistry].path).toMatch(/^\/portal\//);
  });
  it("registers the command destinations used by the HUD", () => {
    expect(PortalRegistry.marketplace.path).toBe("/portal/marketplace");
    expect(PortalRegistry.governance.path).toBe("/portal/governance");
    expect(PortalRegistry.products.path).toBe("/portal/products");
    expect(PortalRegistry["max-sim"].path).toBe("/portal/max-sim");
  });
  it("keeps explicit forecasting navigation distinct from forecasts", () => {
    expect(parseIntent("Open forecasting").target).toBe("forecasting");
    expect(parseIntent("Forecast Revenue").type).toBe("simulate");
  });
});
