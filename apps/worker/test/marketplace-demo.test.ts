import { applyD1Migrations, createExecutionContext, env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import type { Env } from "../src/types";
import marketplaceWorker from "../src/marketplace-worker";
import portalWorker from "../src/index";
import { randomToken } from "../src/customer-auth";
import { D1ProductRepository } from "../src/marketplace/products/repository";
import { sha256 } from "../src/access";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; TEST_MARKETPLACE_SEED: string };
const origin = "https://max.test";
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  for (const statement of bindings.TEST_MARKETPLACE_SEED.replace(/--[^\n]*/g, "").split(";").filter((part) => part.trim()))
    await bindings.DB.prepare(statement).run();
});
async function call(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (options.method && options.method !== "GET") headers.set("Origin", origin);
  return marketplaceWorker.fetch(new Request(origin + path, { ...options, headers }), { ...bindings, MARKETPLACE_ORIGIN: origin });
}

describe("Marketplace demo mode", () => {
  it("exposes only published demo catalog entries without signing in", async () => {
    const list = await (await call("/api/marketplace/products")).json() as { demoMode: boolean; products: Array<{ id: string; title: string; price: number }> };
    expect(list.demoMode).toBe(true);
    expect(list.products).toHaveLength(10);
    expect(list.products.find((p) => p.title === "Identity Physics Foundations")?.price).toBe(49);
    const search = await (await call("/api/marketplace/products?q=physics")).json() as { products: unknown[] };
    expect(search.products).toHaveLength(2);
    const tagged = await (await call("/api/marketplace/products?q=identity")).json() as { products: unknown[] };
    expect(tagged.products).toHaveLength(2);
    const tag = await (await call("/api/marketplace/products?tag=identity")).json() as { products: unknown[] };
    expect(tag.products).toHaveLength(2);
    const beginners = await (await call("/api/marketplace/products?difficulty=beginner")).json() as { products: unknown[] };
    expect(beginners.products).toHaveLength(2);
    expect((await call("/api/marketplace/products?difficulty=expert")).status).toBe(400);
    const cat = await (await call("/api/marketplace/products?category=Simulation")).json() as { products: unknown[] };
    expect(cat.products).toHaveLength(2);
    const featured = await (await call("/api/marketplace/featured")).json() as { products: unknown[] };
    expect(featured.products).toHaveLength(3);
    const groups = await (await call("/api/marketplace/categories")).json() as { categories: string[] };
    expect(groups.categories).toEqual(["Art", "Education", "Knowledge", "Research", "Simulation", "Software"]);
    const detail = await (await call("/api/marketplace/products/identity-physics-foundations")).json() as { product: { title: string } };
    expect(detail.product.title).toBe("Identity Physics Foundations");
    expect((await call("/api/marketplace/products/unknown")).status).toBe(404);
    expect((await call("/api/marketplace/products", { method: "POST" })).status).toBe(405);
  });

  it("never exposes drafts and treats SQL-like searches as text", async () => {
    await bindings.DB.prepare("INSERT INTO marketplace_products(id,slug,title,category,description,price_minor,currency,status) VALUES ('draft','draft','Secret draft','Research','Draft',100,'USD','draft')").run();
    expect((await call("/api/marketplace/products/draft")).status).toBe(404);
    const results = await (await call("/api/marketplace/products?q=%25")).json() as { products: unknown[] };
    expect(results.products).toEqual([]);
  });

  it("preserves currency precision when catalog entries are saved", async () => {
    const repo = new D1ProductRepository(bindings.DB);
    const product = { id: "currency-test", slug: "currency-test", title: "Currency", category: "Research",
      description: "Test", shortDescription: "Test", price: 49, currency: "JPY", status: "published" as const,
      featured: false, tags: ["unique-tag"], author: "Demo Author", difficulty: "advanced" as const, createdAt: "2026-01-01", updatedAt: "2026-01-01" };
    try {
      await repo.create(product);
      expect((await repo.list("unique-tag")).map((p) => p.id)).toContain(product.id);
      expect((await repo.list("", "", false, "Demo Author", "advanced", "unique-tag")).map((p) => p.id)).toEqual([product.id]);
      expect(await bindings.DB.prepare("SELECT price_minor FROM marketplace_products WHERE id=?").bind(product.id).first("price_minor")).toBe(49);
      await repo.update({ ...product, currency: "BHD", price: 1.123 });
      expect((await repo.get(product.id))?.price).toBe(1.123);
      await expect(repo.update({ ...product, currency: "JPY", price: 1.5 })).rejects.toThrow("Invalid currency amount");
    } finally {
      await bindings.DB.prepare("DELETE FROM marketplace_products WHERE id=?").bind(product.id).run();
    }
  });

  it("blocks customer operations even for a real session and creates no orders", async () => {
    const id = crypto.randomUUID(), token = randomToken();
    await bindings.DB.batch([
      bindings.DB.prepare("INSERT INTO customer_accounts(id,identity_subject,name) VALUES (?,?,'Demo Test')").bind(id, id),
      bindings.DB.prepare("INSERT INTO customer_sessions(token_hash,customer_id,expires_at) VALUES (?,?,?)").bind(await sha256(token), id, Date.now() + 60000),
    ]);
    const cookie = `max_session=${token}`;
    for (const path of ["/api/auth/start", "/api/orders", "/api/downloads", "/api/downloads/grant", "/api/downloads/resolve", "/api/library", "/api/reviews", "/api/wardrobe/checkout"]) {
      const response = await call(path, { method: "POST", headers: { Cookie: cookie, "Content-Type": "application/json" }, body: "{}" });
      expect(response.status, path).toBe(403);
      expect(await response.json()).toMatchObject({ demoMode: true });
    }
    for (const path of ["/api/account", "/api/orders", "/api/library", "/api/downloads/resolve"])
      expect((await call(path, { headers: { Cookie: cookie } })).status, path).toBe(403);
    expect(await bindings.DB.prepare("SELECT count(*) AS n FROM marketplace_orders").first("n")).toBe(0);
    expect(await bindings.DB.prepare("SELECT count(*) AS n FROM wardrobe_orders").first("n")).toBe(0);
  });

  it("keeps Portal catalog access behind staff authorization", async () => {
    const path = "https://portal.test/api/marketplace/products";
    const ctx = createExecutionContext();
    const denied = await portalWorker.fetch(new Request(path), bindings, ctx);
    expect(denied.status).toBe(401);
    const allowed = await portalWorker.fetch(new Request(path, { headers: { Authorization: "Bearer synthetic-test-token" } }), bindings, ctx);
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toMatchObject({ demoMode: true });
  });
});
