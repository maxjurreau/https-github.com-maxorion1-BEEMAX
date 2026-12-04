import { env, applyD1Migrations, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import worker from "../src/index";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const origin = "https://https-github-com-maxorion1-beemax.maxjurrreau1350.workers.dev";

beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
});

describe("portal Worker origin policy", () => {
  it("allows the deployed portal origin through preflight while retaining staff authentication", async () => {
    const context = createExecutionContext();
    const preflight = await worker.fetch(new Request(`${origin}/api/bemax/conversations`, {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type,authorization" },
    }), bindings, context);
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    expect(preflight.headers.get("Access-Control-Allow-Headers")).toContain("Authorization");

    const registryPreflight = await worker.fetch(new Request(`${origin}/api/registry/icvs/research-icv`, {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": "PATCH", "Access-Control-Request-Headers": "content-type,authorization" },
    }), bindings, context);
    expect(registryPreflight.status).toBe(204);
    expect(registryPreflight.headers.get("Access-Control-Allow-Methods")).toContain("PATCH");

    const response = await worker.fetch(new Request(`${origin}/api/bemax/conversations`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Test" }),
    }), bindings, context);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Staff sign-in required" });
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(origin);

    const authenticated = await worker.fetch(new Request(`${origin}/api/bemax/conversations`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json", Authorization: "Bearer synthetic-test-token" },
      body: JSON.stringify({ title: "Test" }),
    }), bindings, context);
    expect(authenticated.status).toBe(201);
    expect(await authenticated.json()).toMatchObject({ title: "Test" });
    expect(authenticated.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    await waitOnExecutionContext(context);
  });

  it("rejects an unlisted origin", async () => {
    const response = await worker.fetch(new Request(`${origin}/api/bemax/conversations`, {
      method: "OPTIONS",
      headers: { Origin: "https://untrusted.example", "Access-Control-Request-Method": "POST" },
    }), bindings, createExecutionContext());
    expect(response.status).toBe(403);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});
