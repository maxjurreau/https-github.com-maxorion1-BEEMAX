import { useCallback, useState } from "react";
import { BrowserRouter, Link, Route, Routes, useParams, useSearchParams } from "react-router-dom";
import { useApi } from "../../../pages/src/hooks/useApi";
import { request } from "../api";
import { marketplaceCommand } from "../../../pages/src/bemax/routing/marketplace-commands";

interface Product {
  id: string; slug: string; title: string; category: string; description: string;
  shortDescription: string; price: number; currency: string; featured: boolean;
  tags?: string[]; author?: string | null; difficulty?: string | null; imageUrl?: string | null;
}
interface Catalog { demoMode: boolean; products: Product[] }
const money = (product: Product) => new Intl.NumberFormat("en-US", { style: "currency", currency: product.currency }).format(product.price);

function ProductCard({ product }: { product: Product }) {
  return <Link className="product-card" to={`/product/${product.slug}`}>
    <div className="product-art">{product.imageUrl?.startsWith("https://") ? <img src={product.imageUrl} alt="" loading="lazy" /> : <span>{product.title.slice(0, 1)}</span>}<small>{product.category}</small></div>
    <div className="product-copy"><h3>{product.title}</h3><p>{product.shortDescription}</p><strong>{money(product)}</strong></div>
  </Link>;
}

function DemoCatalog() {
  const [params, setParams] = useSearchParams();
  const [command, setCommand] = useState("");
  const [message, setMessage] = useState("");
  const category = params.get("category") ?? "";
  const query = params.get("q") ?? "";
  const featured = params.get("view") === "featured";
  const difficulty = params.get("difficulty") ?? "";
  const load = useCallback((signal: AbortSignal) => request<Catalog>(
    `/api/marketplace/${featured ? "featured" : "products"}?q=${encodeURIComponent(query)}&category=${encodeURIComponent(category)}&difficulty=${encodeURIComponent(difficulty)}`,
    { signal },
  ), [query, category, featured, difficulty]);
  const loadFeatured = useCallback((signal: AbortSignal) => request<Catalog>("/api/marketplace/featured", { signal }), []);
  const loadCategories = useCallback((signal: AbortSignal) => request<{ categories: string[] }>("/api/marketplace/categories", { signal }), []);
  const state = useApi(load);
  const picks = useApi(loadFeatured);
  const categories = useApi(loadCategories);

  function runCommand(value: string) {
    const selection = marketplaceCommand(value);
    if (!selection) {
      setMessage("Try “show featured products” or “show research products”.");
      return;
    }
    setMessage(selection.featured ? "Showing featured catalog picks." : "");
    const next: Record<string, string> = {};
    if (selection.featured) next.view = "featured";
    if (selection.category) next.category = selection.category;
    if (selection.query) next.q = selection.query;
    if (selection.difficulty) next.difficulty = selection.difficulty;
    setParams(next);
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  }
  return <>
    <section className="hero">
      <div className="eyebrow">MAX MARKETPLACE · DEMO</div>
      <h1>Discover your <em>next.</em></h1>
      <p>Explore the catalog. Purchases and downloads are not available in demo mode.</p>
      <a className="button light" href="#catalog">Explore the marketplace ↗</a>
    </section>
    <section className="panel" aria-labelledby="command-title">
      <div className="eyebrow">BEEMAX</div><h2 id="command-title">Explore with BEEMAX</h2>
      <form onSubmit={(event) => { event.preventDefault(); runCommand(command); }} className="demo-command">
        <label htmlFor="demo-command">Catalog command</label>
        <input id="demo-command" value={command} onChange={(event) => setCommand(event.target.value)} placeholder="Show research products" />
        <button>Go</button>
      </form>
      {message && <p role="status">{message}</p>}
      <p>Try “recommend products” or “show simulation products”. Recommendations are featured catalog picks.</p>
    </section>
    <section aria-label="Categories"><div className="section-heading"><h2>Categories</h2></div>
      {categories.error && <p role="alert">{categories.error}</p>}
      <nav className="category-grid" aria-label="Catalog categories">
        {categories.data?.categories.map((name) => <Link className="category" to={`/?category=${encodeURIComponent(name)}#catalog`} key={name}><strong>{name}</strong><b>↗</b></Link>)}
      </nav>
    </section>
    <section aria-labelledby="picks-title"><div className="section-heading"><h2 id="picks-title">Featured picks</h2></div>
      {picks.error && <p role="alert">{picks.error}</p>}
      {picks.data && <div className="products-grid">{picks.data.products.slice(0, 3).map((p) => <ProductCard key={p.id} product={p} />)}</div>}
    </section>
    <section id="catalog">
      <div className="section-heading"><h2>{category || (difficulty ? `${difficulty} products` : featured ? "Featured products" : "All products")}</h2>
        <form onSubmit={(event) => { event.preventDefault(); const q = String(new FormData(event.currentTarget).get("q") ?? "").trim(); setParams(q ? { q } : {}); }}>
          <label className="sr-only" htmlFor="demo-search">Search products</label>
          <input id="demo-search" name="q" key={query} defaultValue={query} maxLength={100} type="search" placeholder="Search products" />
          <button>Search</button>
        </form>
      </div>
      {state.loading && <p role="status">Loading catalog…</p>}
      {state.error && <p role="alert">{state.error}</p>}
      {state.data && (state.data.products.length ? <div className="products-grid">{state.data.products.map((p) => <ProductCard key={p.id} product={p} />)}</div> : <p>No products found.</p>)}
    </section>
  </>;
}

function DemoProduct() {
  const { slug } = useParams();
  const load = useCallback((signal: AbortSignal) => request<{ product: Product }>(`/api/marketplace/products/${encodeURIComponent(slug ?? "")}`, { signal }), [slug]);
  const state = useApi(load);
  return <section className="detail">
    {state.loading && <p role="status">Loading product…</p>}
    {state.error && <p role="alert">{state.error}</p>}
    {state.data && <><div className="detail-art">{state.data.product.imageUrl?.startsWith("https://") ? <img src={state.data.product.imageUrl} alt="" /> : state.data.product.title.slice(0, 1)}</div><div>
      <div className="eyebrow">{state.data.product.category} · DEMO</div><h1>{state.data.product.title}</h1>
      <p>{state.data.product.description}</p>
      {state.data.product.author && <p>Author: {state.data.product.author}</p>}
      {state.data.product.difficulty && <p>Difficulty: {state.data.product.difficulty}</p>}
      {!!state.data.product.tags?.length && <p>Tags: {state.data.product.tags.join(", ")}</p>}
      <h2>{money(state.data.product)}</h2>
      <p>Purchases and downloads are unavailable in demo mode.</p><Link to="/">← Back to catalog</Link>
    </div></>}
  </section>;
}

export function DemoMarketplace() {
  return <BrowserRouter><a className="skip" href="#main">Skip to content</a>
    <header><Link className="logo" to="/">MAX<span>MARKETPLACE DEMO</span></Link><nav><Link to="/">Catalog</Link><Link to="/#catalog">Products</Link></nav></header>
    <main id="main"><Routes><Route path="/" element={<DemoCatalog />} /><Route path="/hud" element={<DemoCatalog />} /><Route path="/product/:slug" element={<DemoProduct />} /><Route path="*" element={<section className="empty"><h1>Page unavailable in demo mode</h1><Link to="/">Explore the catalog →</Link></section>} /></Routes></main>
    <footer><Link className="logo" to="/">MAX</Link><p>Explore the MAX ecosystem.</p></footer>
  </BrowserRouter>;
}
