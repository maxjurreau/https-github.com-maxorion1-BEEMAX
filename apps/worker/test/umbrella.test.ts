import { env, SELF, applyD1Migrations } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const auth = { Authorization: "Bearer synthetic-test-token" };
const call = (path: string, init: RequestInit = {}) =>
  SELF.fetch(`https://portal.test${path}`, {
    ...init,
    headers: { ...auth, ...Object.fromEntries(new Headers(init.headers).entries()) },
  });

beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
});

describe("Umbrella domain registry API", () => {
  it("requires staff auth and lists the seeded first-class domains", async () => {
    expect((await SELF.fetch("https://portal.test/api/domains")).status).toBe(401);
    const response = await call("/api/domains");
    expect(response.status).toBe(200);
    const body = await response.json() as { items: Array<{ slug: string; status: string }> };
    expect(body.items.map((item) => item.slug)).toEqual(expect.arrayContaining([
      "games", "sports", "institute", "research", "education", "media", "finance",
      "economics", "commerce", "law", "governance", "art", "foundation",
      "human-performance", "technology", "quantum", "reality", "frontier",
    ]));
    expect(body.items).toHaveLength(18);
    expect(body.items.every((item) => item.status === "planned")).toBe(true);
  });

  it("filters and bounds list queries and resolves a domain by slug", async () => {
    const filtered = await call("/api/domains?category=industry&limit=2");
    expect(filtered.status).toBe(200);
    expect((await filtered.json() as { items: unknown[] }).items).toHaveLength(2);
    expect((await call("/api/domains?limit=101")).status).toBe(400);
    expect((await call("/api/domains/games")).status).toBe(200);
    expect((await call("/api/domains/missing-domain")).status).toBe(404);
  });

  it("creates validated metadata-first records and rejects duplicate slugs", async () => {
    const payload = { slug: "test-lab", name: "Test Lab", category: "research", description: "Registry fixture", metadata: { maturity: "registry" } };
    const created = await call("/api/domains", { method: "POST", body: JSON.stringify(payload) });
    expect(created.status).toBe(201);
    const row = await created.json() as Record<string, unknown>;
    expect(row).toMatchObject({ slug: payload.slug, name: payload.name, status: "planned", metadata: payload.metadata });
    expect(typeof row.id).toBe("string");
    expect((await call("/api/domains", { method: "POST", body: JSON.stringify(payload) })).status).toBe(409);
    expect((await call("/api/domains", { method: "POST", body: JSON.stringify({ ...payload, slug: "Bad Slug" }) })).status).toBe(400);
    expect((await call("/api/domains", { method: "POST", body: "{" })).status).toBe(400);
  });

  it("updates a domain without allowing identity fields or deleting history", async () => {
    const created = await call("/api/domains", {
      method: "POST",
      body: JSON.stringify({ slug: "update-lab", name: "Update Lab", category: "research" }),
    });
    const row = await created.json() as { id: string };
    const updated = await call(`/api/domains/${row.id}`, {
      method: "PUT",
      body: JSON.stringify({ status: "active", ownerIcv: "icv-research" }),
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ status: "active", ownerIcv: "icv-research" });
    expect((await call(`/api/domains/${row.id}`, { method: "DELETE" })).status).toBe(405);
    expect((await call(`/api/domains/${row.id}`, { method: "PUT", body: JSON.stringify({ status: "unknown" }) })).status).toBe(400);
  });

  it("requires Governor permission for writes", async () => {
    const response = await SELF.fetch("https://portal.test/api/domains", {
      method: "POST",
      headers: { Authorization: "Bearer portal-os1-operator", "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "operator-domain", name: "Operator Domain", category: "research" }),
    });
    expect(response.status).toBe(403);
  });
});
