import { describe, expect, it } from "vitest";
import { staffIdentity } from "../src/access";
import type { Env } from "../src/types";

const request = (token: string, host = "https://portal.example") => new Request(`${host}/api/session`, { headers: { Authorization: `Bearer ${token}` } });
const env = (values: Partial<Env> = {}) => values as Env;

describe("published staff bootstrap credentials", () => {
  it("rejects every published bootstrap credential on remote requests", async () => {
    for (const token of ["portal-os1-governor", "portal-os1-admin", "portal-os1-operator", "portal-os1-readonly"]) {
      expect(await staffIdentity(request(token), env({ ENVIRONMENT: "production", GOVERNOR_API_TOKEN: "configured-secret" }))).toBeNull();
      expect(await staffIdentity(request(token), env())).toBeNull();
    }
  });
  it("rejects published credentials in production even if configured or using localhost", async () => {
    expect(await staffIdentity(request("portal-os1-governor", "http://localhost:8787"), env({ ENV: "production", GOVERNOR_API_TOKEN: "portal-os1-governor" }))).toBeNull();
  });
  it("preserves configured credentials and local nonproduction bootstrap", async () => {
    expect(await staffIdentity(request("configured-secret"), env({ ENV: "production", GOVERNOR_API_TOKEN: "configured-secret" }))).toEqual({ id: "governor", role: "Governor" });
    expect(await staffIdentity(request("portal-os1-operator", "http://localhost:8787"), env())).toEqual({ id: "operator", role: "Operator" });
  });
});
