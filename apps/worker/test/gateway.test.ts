import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { sha256 } from "../src/access";
import worker from "../src/index";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const origin = "http://localhost:5173";
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
});

async function request(path: string, options: RequestInit = {}, overrides: Partial<Env> = {}) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(
    new Request(`https://portal.example${path}`, options),
    { ...bindings, ...overrides },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

describe("BEEMAX gateway boundary", () => {
  it("keeps staff authentication, governor write permission and exact-origin checks", async () => {
    expect((await request("/api/domains")).status).toBe(401);
    const role = JSON.stringify([{ id: "operator", role: "Operator", tokenSha256: await sha256("test-operator") }]);
    const denied = await request("/api/icvs/worker/start", {
      method: "POST", headers: { Origin: origin, Authorization: "Bearer test-operator" },
    }, { STAFF_CREDENTIALS: role });
    expect(denied.status).toBe(403);
    expect(denied.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    const badOrigin = await request("/api/domains", {
      headers: { Origin: "https://untrusted.example", Authorization: "Bearer synthetic-test-token" },
    });
    expect(badOrigin.status).toBe(403);
  });

  it("creates and verifies a scheduled match through the protected gateway", async () => {
    const path = "/api/sports/games";
    const body = JSON.stringify({ league: "NFL", homeTeam: "Jets", awayTeam: "Bills" });
    expect((await request(path, { method: "POST", body })).status).toBe(401);
    const operator = { STAFF_CREDENTIALS: JSON.stringify([
      { id: "sports-operator", role: "Operator", tokenSha256: await sha256("sports-operator-test") },
    ]) };
    expect((await request(path, {
      method: "POST", body, headers: { Authorization: "Bearer sports-operator-test", Origin: origin },
    }, operator)).status).toBe(403);
    const headers = { Authorization: "Bearer synthetic-test-token", Origin: origin };
    expect((await request(path, { method: "POST", headers, body: "{}" })).status).toBe(400);
    const response = await request(path, { method: "POST", headers, body });
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const result = await response.json() as { game: { id: string } };
    expect(result).toMatchObject({
      game: { league: "NFL", homeTeam: "Jets", awayTeam: "Bills", status: "SCHEDULED", score: { home: 0, away: 0 } },
      provenance: [{ source: "SportsICV", entityId: result.game.id, type: "SPORTS.GAME_CREATED", dependencies: [] }],
      verification: { valid: true, divergence: 0 }, storage: "REQUEST_ONLY",
    });
  });

  it("reads actual division data and returns 404 for unknown domains", async () => {
    const headers = { Authorization: "Bearer synthetic-test-token", Origin: origin };
    const list = await request("/api/domains", { headers });
    expect(list.status).toBe(200);
    expect(list.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    expect(await list.json()).toEqual(expect.arrayContaining([expect.objectContaining({ id: "max-games", name: "MAX Games" })]));
    const detail = await request("/api/domains/MAX-GAMES", { headers });
    expect(await detail.json()).toMatchObject({ id: "max-games", name: "MAX Games" });
    expect((await request("/api/domains/nonexistent", { headers })).status).toBe(404);
    expect((await request("/api/domains", { method: "DELETE", headers })).status).toBe(405);
  });

  it("protects the module catalog and returns declared modules without claiming live health", async () => {
    expect((await request("/api/modules")).status).toBe(401);
    const headers = { Authorization: "Bearer synthetic-test-token" };
    const list = await request("/api/modules", { headers });
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "MAX-SIM", availability: "READ_ONLY" }),
      expect.objectContaining({ id: "MAX-PHYSICS", availability: "PLANNED" }),
    ]));
    expect(await (await request("/api/modules/max-sim", { headers })).json()).toMatchObject({ id: "MAX-SIM" });
    expect((await request("/api/modules/missing", { headers })).status).toBe(404);
    expect((await request("/api/modules", { method: "POST", headers })).status).toBe(405);
  });

  it("scopes knowledge search and sources to the signed-in owner", async () => {
    const credentials = JSON.stringify([
      { id: "knowledge-a", role: "Operator", tokenSha256: await sha256("knowledge-a-token") },
      { id: "knowledge-b", role: "Operator", tokenSha256: await sha256("knowledge-b-token") },
    ]);
    for (const owner of ["knowledge-a", "knowledge-b"]) {
      await bindings.DB.prepare("INSERT INTO bemax_memory_nodes (id,owner_id,type,label,content,created_at,metadata) VALUES (?,?,?,?,?,?,?)")
        .bind(`source-${owner}`, owner, "evidence", `shared ${owner}`, `private ${owner}`, "2026-01-01", "{}").run();
    }
    const headers = { Authorization: "Bearer knowledge-a-token" };
    const overrides = { STAFF_CREDENTIALS: credentials };
    expect((await request("/api/knowledge/sources")).status).toBe(401);
    const sources = await request("/api/knowledge/sources", { headers }, overrides);
    expect(sources.headers.get("Cache-Control")).toBe("no-store");
    expect(await sources.json()).toMatchObject({ items: [{ id: "source-knowledge-a" }], hasMore: false });
    const search = await request("/api/knowledge/search?q=shared", { headers }, overrides);
    expect(await search.json()).toMatchObject([{ id: "source-knowledge-a" }]);
    expect((await request("/api/knowledge/search", { headers }, overrides)).status).toBe(400);
    expect((await request("/api/knowledge/index", { method: "POST", headers: { Authorization: "Bearer synthetic-test-token" } })).status).toBe(503);
    expect((await request("/api/knowledge/verify", { method: "POST", headers: { Authorization: "Bearer synthetic-test-token" } })).status).toBe(503);
  });

  it("reports stored runtime data and does not claim unconfigured operations succeeded", async () => {
    const headers = { Authorization: "Bearer synthetic-test-token" };
    const status = await request("/api/runtime/status", { headers });
    expect(status.status).toBe(200);
    expect(await status.json()).toMatchObject({ source: "Stored kernel process states", processes: expect.any(Array) });
    const legacy = await request("/api/runtime", { headers });
    expect(legacy.status).toBe(200);
    expect(await legacy.json()).toMatchObject({ source: "Stored kernel process states" });
    const health = await request("/api/runtime/health", { headers });
    expect(await health.json()).toMatchObject({ services: expect.any(Array), sampledAt: expect.any(String) });
    const topology = await request("/api/architect/topology", { headers });
    expect(topology.status).toBe(200);
    expect(await topology.json()).toMatchObject({
      schemaVersion: 1, nodes: expect.any(Array), edges: expect.any(Array), sampledAt: expect.any(String),
    });
    expect((await request("/api/topology", { headers })).status).toBe(200);
    expect((await request("/api/topology/", { headers })).status).toBe(200);
    expect((await request("/api/provenance", { headers })).status).toBe(503);
    for (const action of ["start", "stop", "restart"]) {
      expect((await request(`/api/icvs/example/${action}`, { method: "POST", headers })).status).toBe(405);
    }
    for (const [path, method] of [
      ["/api/simulations", "POST"],
      ["/api/simulations/example/replay", "POST"],
      ["/api/events", "POST"],
      ["/api/messages", "POST"],
      ["/api/provenance/example/verify", "POST"],
      ["/api/assets", "POST"],
      ["/api/architect/runtime", "GET"],
    ]) {
      const response = await request(path!, { method, headers });
      expect(response.status, path).toBe(503);
      expect(await response.json()).toMatchObject({ status: "UNCONFIGURED" });
    }
    const audit = await bindings.DB.prepare(
      "SELECT actor, status FROM access_audit WHERE resource = ? AND action = 'POST' ORDER BY rowid DESC LIMIT 1",
    ).bind("/api/icvs/example/start").first();
    expect(audit).toMatchObject({ actor: "governor", status: 405 });
  });
});

describe("host-bound kernel services", () => {
  it("starts an ICV and routes events and messages through the actual kernel", async () => {
    const { Kernel } = await import("../../../max-core/runtime/index");
    const { gateway, kernelServices, provenanceEventServices } = await import("../../../services/api-gateway/src/index");
    const { ProvenanceRecorder } = await import("../../../max-core/provenance/ProvenanceRecorder");
    const kernel = new Kernel();
    const recorder = new ProvenanceRecorder();
    recorder.record({ id: "record-1", type: "SPORTS.RESULT", source: "sports", timestamp: 100,
      entityId: "game-1", payload: {}, dependencies: [], version: "1" });
    const received: string[] = [];
    let close: (() => void) | undefined;
    kernel.icvs.register({
      id: "markets", name: "Markets",
      async initialize(context) {
        const off = context.events.subscribe("SPORTS.RESULT", async () => { received.push("event"); });
        const unregister = context.messages.register("markets", async () => { received.push("message"); });
        close = () => { off(); unregister(); };
      },
      async execute() {},
      async shutdown() { close?.(); },
    });
    const services = {
      ...kernelServices(kernel),
      ...provenanceEventServices(recorder),
      domains: { async list() { return []; }, async get() { return null; } },
      runtime: { async status() { return Response.json({}); }, async health() { return Response.json({}); } },
      architect: { async topology() { return Response.json({}); } },
    };
    const call = (path: string, options: RequestInit = {}) =>
      gateway.fetch(new Request(`https://portal.example${path}`, options), { services });
    expect((await call("/api/knowledge/sources")).status).toBe(503);
    expect((await call("/api/icvs/markets/start", { method: "POST" })).status).toBe(405);
    await kernel.runtime.start("markets");
    expect(await (await call("/api/icvs/markets/status")).json()).toMatchObject({ id: "markets", state: "RUNNING" });
    expect((await call("/api/icvs/missing", {})).status).toBe(404);
    expect(await (await call("/api/provenance")).json()).toMatchObject([{ id: "record-1", entityId: "game-1" }]);
    expect(await (await call("/api/provenance/record-1")).json()).toMatchObject({ id: "record-1" });
    expect((await call("/api/provenance/missing")).status).toBe(404);
    const event = { id: "event-1", type: "SPORTS.RESULT", source: "sports", timestamp: 100, payload: { gameId: "1" } };
    const message = { id: "message-1", from: "sports", to: "markets", action: "REVIEW", timestamp: 100, payload: {} };
    expect((await call("/api/events", { method: "POST", body: JSON.stringify(event) })).status).toBe(200);
    expect((await call("/api/messages", { method: "POST", body: JSON.stringify(message) })).status).toBe(200);
    expect(received).toEqual(["event", "message"]);
    expect((await call("/api/events", { method: "POST", body: JSON.stringify({ id: "invalid" }) })).status).toBe(400);
    expect((await call("/api/events", { method: "POST", body: "x".repeat(65537) })).status).toBe(413);
    expect((await call("/api/icvs/markets/stop", { method: "POST" })).status).toBe(405);
    await kernel.runtime.stop("markets");
    expect(kernel.runtime.status("markets").state).toBe("STOPPED");
    const created = await call("/api/assets", { method: "POST", body: JSON.stringify({ name: "court" }) });
    expect(created.status).toBe(201);
    const asset = await created.json() as { identity: { id: string }; state: { name: string } };
    expect(asset.state.name).toBe("court");
    expect(kernel.objects.get(asset.identity.id)?.identity.type).toBe("asset");
    expect(await (await call("/api/assets")).json()).toEqual([asset]);
  });
});

describe("host-bound simulation service", () => {
  it("creates a registered model, advances it and verifies real provenance", async () => {
    const { gateway, simulationServices, provenanceEventServices } = await import("../../../services/api-gateway/src/index");
    const { ProvenanceRecorder } = await import("../../../max-core/provenance/ProvenanceRecorder");
    const recorder = new ProvenanceRecorder();
    recorder.record({ id: "sim-1", source: "test", type: "event", timestamp: 1, entityId: "entity", payload: {}, dependencies: [], version: "1" });
    let diverge = false;
    const models = new Map([["counter", {
      id: "counter", version: "1", initial: { value: 0 } as Record<string, unknown>,
      dependencies: ["counter-v1"], confidence: 1,
      step: (state: Readonly<Record<string, unknown>>, context: { inputs: Readonly<Record<string, unknown>> }) =>
        ({ value: Number(state.value) + Number(context.inputs.add) + (diverge ? 1 : 0) }),
    }]]);
    const services = {
      ...simulationServices(models, () => "sim-1"),
      ...provenanceEventServices(recorder),
      domains: { async list() { return []; }, async get() { return null; } },
      runtime: { async status() { return Response.json({}); }, async health() { return Response.json({}); } },
      architect: { async topology() { return Response.json({}); } },
    };
    const call = (path: string, options: RequestInit = {}) =>
      gateway.fetch(new Request(`https://portal.example${path}`, options), { services });
    const unknown = await call("/api/simulations", { method: "POST", body: JSON.stringify({ modelId: "missing" }) });
    expect(unknown.status).toBe(404);
    const created = await call("/api/simulations", { method: "POST", body: JSON.stringify({ modelId: "counter" }) });
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ id: "sim-1", tick: 0, state: { value: 0 } });
    expect((await call("/api/simulations/sim-1/replay", { method: "POST" })).status).toBe(409);
    for (const add of [2, 3]) {
      const response = await call("/api/simulations/sim-1/advance", { method: "POST", body: JSON.stringify({ inputs: { add } }) });
      expect(response.status).toBe(200);
    }
    const record = await (await call("/api/provenance/sim-1")).json() as { records: unknown[] };
    expect(record.records).toHaveLength(2);
    expect(await (await call("/api/provenance/sim-1/verify", { method: "POST" })).json()).toEqual({ valid: true, divergence: 0 });
    diverge = true;
    expect(await (await call("/api/simulations/sim-1/replay", { method: "POST" })).json()).toEqual({ valid: false, divergence: 1 });
  });
});
