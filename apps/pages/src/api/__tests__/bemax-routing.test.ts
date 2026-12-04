import { describe, expect, it } from "vitest";
import { parseIntent } from "../../bemax/routing/intent-parser";
import { PortalRegistry } from "../../bemax/routing/registry";
import { researchWorkflowCommand } from "../../bemax/routing/research-command";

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
  it("opens the topology page from a command", () => {
    expect(parseIntent("Show topology")).toMatchObject({ type: "navigate", target: "topology" });
    expect(PortalRegistry.topology.path).toBe("/portal/twin");
  });
  it.each([["Open MAX-SPORTS", "max-sports"], ["Go to MAX GAMES", "max-games"]] as const)(
    "%s opens the domain workspace",
    (query, target) => {
      expect(parseIntent(query)).toMatchObject({ type: "navigate", target });
      expect(PortalRegistry[target].path).toMatch(/^\/portal\//);
    },
  );
});


it("opens the sports tool only for an explicit create-game command", () => {
  expect(parseIntent("Create a football game.")).toMatchObject({ type: "tool", target: "max-sports" });
  expect(parseIntent("Do not create a football game")).toMatchObject({ type: "query" });
});

it("recognises only explicit research workflow creation requests", () => {
  expect(researchWorkflowCommand('Create a workflow: "Research sportsbook regulations in New York."')).toBe("Research sportsbook regulations in New York.");
  expect(researchWorkflowCommand("Create a research workflow: Sportsbook regulations")).toBe("Sportsbook regulations");
  expect(researchWorkflowCommand("Do not create a workflow: Research regulations")).toBeNull();
  expect(researchWorkflowCommand("Create a workflow: Publish a product")).toBeNull();
  expect(researchWorkflowCommand("Research sportsbook regulations in New York")).toBeNull();
});

it.each([
  ["Open Mission Control", "mission-control", "/portal/mission-control"],
  ["Show Security Center", "security-center", "/governor/security"],
  ["Show Governor Dashboard", "governor-dashboard", "/portal/governor"],
  ["Show ecosystem topology", "architect", "/beemax/architect"],
] as const)("routes %s to the requested workspace", (query, target, path) => {
  expect(parseIntent(query)).toMatchObject({ type: "navigate", target });
  expect(PortalRegistry[target].path).toBe(path);
});
