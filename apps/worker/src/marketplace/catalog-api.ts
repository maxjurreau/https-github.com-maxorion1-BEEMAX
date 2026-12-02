import type { Env } from "../types";
import { marketplaceConfig } from "./config";
import { D1ProductRepository } from "./products/repository";

export async function catalogApi(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith("/api/marketplace/")) return null;
  if (request.method !== "GET") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const demoMode = marketplaceConfig(env).demoMode;
  if (path === "/api/marketplace/config") return Response.json(marketplaceConfig(env));
  const repo = new D1ProductRepository(env.DB);
  const query = url.searchParams.get("q") ?? "";
  const category = url.searchParams.get("category") ?? "";
  const author = url.searchParams.get("author") ?? "";
  const difficulty = url.searchParams.get("difficulty") ?? "";
  const tag = url.searchParams.get("tag") ?? "";
  if (query.length > 100 || category.length > 100 || author.length > 100 || tag.length > 100 ||
      (difficulty !== "" && !["beginner", "intermediate", "advanced"].includes(difficulty)))
    return Response.json({ error: "Invalid catalog query" }, { status: 400 });
  if (path === "/api/marketplace/products" || path === "/api/marketplace/featured") {
    const products = await repo.list(query, category, path.endsWith("/featured"), author, difficulty, tag);
    return Response.json({ demoMode, products });
  }
  if (path === "/api/marketplace/categories") {
    const rows = await env.DB.prepare("SELECT DISTINCT category FROM marketplace_products WHERE status='published' ORDER BY category").all<{category: string}>();
    return Response.json({ demoMode, categories: rows.results.map((row) => row.category) });
  }
  const match = path.match(/^\/api\/marketplace\/products\/([a-z0-9-]+)$/);
  if (match) {
    const product = await repo.get(match[1]);
    return product ? Response.json({ demoMode, product }) : Response.json({ error: "Product not found" }, { status: 404 });
  }
  return Response.json({ error: "Not found" }, { status: 404 });
}
