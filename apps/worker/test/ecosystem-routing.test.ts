import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";
import contract from "../../../contracts/routing.api.json";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
async function request(path: string, method = "GET", body?: unknown, token = "synthetic-test-token") {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  }), bindings, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

describe("ecosystem registry and routing", () => {
  it("requires staff access and returns declarations without invented health", async () => {
    expect((await request("/api/registries", "GET", undefined, "")).status).toBe(401);
    expect((await request("/api/registries", "GET", undefined, "synthetic-operator-token")).status).toBe(403);
    const response = await request("/api/registries");
    expect(response.status).toBe(200);
    const data = await response.json() as { modules: { id: string; status: string; health: { status: string } }[]; icvs: { id: string; status: string }[]; workflows: { id: string; sequence: string[]; status: string }[] };
    expect(data.modules).toHaveLength(15);
    expect(data.modules.find((x) => x.id === "max-sport")).toMatchObject({ status: "planned", health: { status: "unknown" } });
    expect(data.modules.every((x) => x.health.status === "unknown")).toBe(true);
    expect(data.icvs).toHaveLength(8);
    expect(data.icvs.find((x) => x.id === "research-icv")?.status).toBe("planned");
    expect(data.workflows[0]).toMatchObject({ id: "report-generation", status: "planned" });
    expect(data.workflows[0].sequence.every((id) => data.icvs.some((icv) => icv.id === id))).toBe(true);
    const topology = (data as unknown as { topology: { nodes: { id: string }[]; edges: { from: string; to: string }[] } }).topology;
    expect(topology.nodes.map((node) => node.id)).toEqual(["max-compute", "max-core", "bemax", "max-sim", "max-sport"]);
    expect(topology.edges.every((edge) => [edge.from, edge.to].every((id) => topology.nodes.some((node) => node.id === id)))).toBe(true);
  });
  it("returns a proposed route without executing or inventing an outcome", async () => {
    const id = "22222222-2222-4222-8222-222222222222";
    const response = await request("/api/router", "POST", { request_id: id, message: contract.example.message, user_id: "governor" });
    expect(response.status).toBe(200);
    const data = await response.json() as { requestId: string; data: { intent: unknown; routing: unknown; response: unknown } };
    expect(data.requestId).toBe(id);
    expect(data.data.intent).toEqual(contract.example.intent);
    expect(data.data.routing).toEqual(contract.example.routing);
    expect(data.data.response).toEqual({ status: "proposed", correlation_id: id, execution_path: [] });
    const other = await request("/api/router", "POST", { message: "Hello" });
    expect(await other.json()).toMatchObject({ data: { intent: null, routing: null, response: { status: "unrecognised", execution_path: [] } } });
  });
  it("enforces method, identity, input bounds and governor-only access", async () => {
    expect((await request("/api/router", "POST", { message: "x" }, "")).status).toBe(401);
    expect((await request("/api/router", "POST", { message: "x" }, "synthetic-operator-token")).status).toBe(403);
    expect((await request("/api/router", "GET")).status).toBe(405);
    expect((await request("/api/router", "POST", { message: "x", user_id: "someone-else" })).status).toBe(403);
    for (const body of [{ message: "" }, { message: "x".repeat(4001) }, { message: "x", request_id: "not-uuid" }, { message: "x", timestamp: "yesterday" }, { message: "x", context: [] }]) {
      expect((await request("/api/router", "POST", body)).status).toBe(400);
    }
  });
});
