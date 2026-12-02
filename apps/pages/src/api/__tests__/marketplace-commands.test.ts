import { describe, expect, it } from "vitest";
import { marketplaceCommand } from "../../bemax/routing/marketplace-commands";

describe("Marketplace commands", () => {
  it.each([
    ["Open Marketplace", { open: true, label: "Marketplace" }],
    ["Show Products", { label: "Marketplace products" }],
    ["Show Featured Products", { featured: true }],
    ["Recommend Products", { featured: true }],
    ["Recommend beginner products", { difficulty: "beginner" }],
    ["Show products about Identity Physics", { query: "identity physics" }],
    ["Show Research Products", { category: "Research" }],
    ["Show Simulation Products", { category: "Simulation" }],
    ["Show Software Products", { category: "Software" }],
  ])("routes %s to the catalog", (text, result) => expect(marketplaceCommand(text)).toMatchObject(result));

  it("does not execute negated or partial commands", () => {
    expect(marketplaceCommand("do not show products")).toBeUndefined();
    expect(marketplaceCommand("purchase products")).toBeUndefined();
  });
});
