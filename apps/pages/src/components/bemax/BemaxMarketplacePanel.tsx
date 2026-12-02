import { useEffect, useState } from "react";
import { api } from "../../api/client";

export interface CatalogProduct { id: string; title: string; category: string; shortDescription: string; price: number; currency: string }
export interface CatalogResponse { demoMode: boolean; products: CatalogProduct[] }

export function BemaxMarketplacePanel() {
  const [featured, setFeatured] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api<CatalogResponse>("/api/marketplace/featured", { signal: controller.signal }),
      api<{ categories: string[] }>("/api/marketplace/categories", { signal: controller.signal }),
    ]).then(([picks, groups]) => { setFeatured(picks.products); setCategories(groups.categories); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Marketplace unavailable."); });
    return () => controller.abort();
  }, []);
  return <section aria-label="Marketplace panel">
    <h3>Marketplace</h3>
    <p>Categories: {categories.length ? categories.join(" · ") : "None available"}</p>
    {error && <p role="alert">{error}</p>}
    <h4>Featured catalog picks</h4>
    {featured.length ? <ul>{featured.slice(0, 3).map((product) => <li key={product.id}>{product.title} · {product.category}</li>)}</ul> : <p>No featured products available.</p>}
    <p>Ask BEEMAX to show research, simulation, software, or featured products.</p>
  </section>;
}
