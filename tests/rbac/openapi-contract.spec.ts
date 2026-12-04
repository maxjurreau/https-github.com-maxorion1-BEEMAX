import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../../apps/worker/src/index";
import type { Env } from "../../apps/worker/src/types";

type Schema = { $ref?: string; allOf?: Schema[]; type?: string | string[]; required?: string[]; properties?: Record<string, Schema>; items?: Schema; enum?: unknown[]; const?: unknown; minimum?: number; maximum?: number };
type ResponseSpec = { $ref?: string; content?: { "application/json"?: { schema?: Schema } } };
type Operation = { "x-implementation-status"?: string; "x-required-role"?: string; "x-contract-test"?: { path: string; status: number; body?: unknown }; responses: Record<string, ResponseSpec> };
const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; TEST_OPENAPI: string };
const spec = JSON.parse(bindings.TEST_OPENAPI) as { servers: { url: string }[]; paths: Record<string, Record<string, Operation>>; components: { schemas: Record<string, Schema>; responses: Record<string, ResponseSpec> } };
const operations = Object.entries(spec.paths).flatMap(([path, item]) => Object.entries(item)
  .filter(([method, op]) => ["get", "post", "put", "patch", "delete"].includes(method) && op["x-implementation-status"] === "implemented" && op["x-required-role"] === "Governor")
  .map(([method, op]) => ({ path, method, op })));
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
function responseSpec(response: ResponseSpec): ResponseSpec {
  return response.$ref ? spec.components.responses[response.$ref.split("/").at(-1)!]! : response;
}
function checkSchema(value: unknown, schema: Schema, at = "response"): void {
  if (schema.$ref) {
    const name = schema.$ref.split("/").at(-1)!;
    expect(spec.components.schemas[name], `${at} schema ${name}`).toBeDefined();
    return checkSchema(value, spec.components.schemas[name]!, at);
  }
  for (const child of schema.allOf ?? []) checkSchema(value, child, at);
  const types = schema.type ? (Array.isArray(schema.type) ? schema.type : [schema.type]) : [];
  const matches = (type: string) => type === "null" ? value === null : type === "array" ? Array.isArray(value) : type === "object" ? !!value && typeof value === "object" && !Array.isArray(value) : type === "integer" ? typeof value === "number" && Number.isInteger(value) : typeof value === type;
  if (types.length) expect(types.some(matches), `${at} type`).toBe(true);
  if (schema.enum) expect(schema.enum, `${at} enum`).toContain(value);
  if (schema.const !== undefined) expect(value, `${at} const`).toEqual(schema.const);
  if (typeof value === "number" && schema.minimum !== undefined) expect(value, `${at} minimum`).toBeGreaterThanOrEqual(schema.minimum);
  if (typeof value === "number" && schema.maximum !== undefined) expect(value, `${at} maximum`).toBeLessThanOrEqual(schema.maximum);
  if (Array.isArray(value) && schema.items) value.forEach((item, i) => checkSchema(item, schema.items!, `${at}[${i}]`));
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const object = value as Record<string, unknown>;
    for (const key of schema.required ?? []) expect(object, `${at}.${key}`).toHaveProperty(key);
    for (const [key, child] of Object.entries(schema.properties ?? {})) if (key in object) checkSchema(object[key], child, `${at}.${key}`);
  }
}
async function call(method: string, path: string, token: string, body?: unknown) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${spec.servers[0]!.url}${path}`, {
    method: method.toUpperCase(), headers: { ...(token && { Authorization: `Bearer ${token}` }), "Content-Type": "application/json" },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  }), bindings, ctx);
  await waitOnExecutionContext(ctx); return response;
}
describe("implemented Governor operations from OpenAPI", () => {
  it("declares a contract test for every implemented Governor operation", () => {
    expect(operations.length).toBeGreaterThanOrEqual(20);
    expect(operations.filter(({ op }) => !op["x-contract-test"]).map(({ path, method }) => `${method} ${path}`)).toEqual([]);
  });
  for (const { path, method, op } of operations) {
    it(`${method.toUpperCase()} ${path} follows declared access and response schema`, async () => {
      const sample = op["x-contract-test"]!;
      const anonymous = await call(method, sample.path, "", sample.body);
      expect(anonymous.status).toBe(401);
      checkSchema(await anonymous.json(), responseSpec(op.responses["401"]!).content!["application/json"]!.schema!);
      const operator = await call(method, sample.path, "synthetic-operator-token", sample.body);
      expect(operator.status).toBe(403);
      checkSchema(await operator.json(), responseSpec(op.responses["403"]!).content!["application/json"]!.schema!);
      const governor = await call(method, sample.path, "synthetic-test-token", sample.body);
      expect(governor.status).toBe(sample.status);
      const schema = responseSpec(op.responses[String(sample.status)]!).content?.["application/json"]?.schema;
      expect(schema).toBeDefined();
      checkSchema(await governor.json(), schema!);
    });
  }
});
