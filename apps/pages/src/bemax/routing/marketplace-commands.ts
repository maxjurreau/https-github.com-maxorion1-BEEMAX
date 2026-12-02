export type MarketplaceSelection = { category?: string; featured?: boolean; open?: boolean; query?: string; difficulty?: string; label: string };

export function marketplaceCommand(value: string): MarketplaceSelection | undefined {
  const command = value.toLowerCase().trim().replace(/[.!?]+$/, "").replace(/\s+/g, " ");
  const commands: Record<string, MarketplaceSelection> = {
    "open marketplace": { open: true, label: "Marketplace" },
    "show products": { label: "Marketplace products" },
    "show featured products": { featured: true, label: "Featured products" },
    "recommend products": { featured: true, label: "Featured catalog picks" },
    "recommend beginner products": { difficulty: "beginner", label: "Beginner products" },
    "show research products": { category: "Research", label: "Research products" },
    "show simulation products": { category: "Simulation", label: "Simulation products" },
    "show software products": { category: "Software", label: "Software products" },
  };
  if (Object.hasOwn(commands, command)) return commands[command];
  const match = command.match(/^show products about (.{1,100})$/);
  return match ? { query: match[1], label: `Products about ${match[1]}` } : undefined;
}
