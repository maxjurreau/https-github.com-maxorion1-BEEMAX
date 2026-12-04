import { describe, expect, it } from "vitest";
import { gateway } from "../../../services/api-gateway/src/index";

const services = {
  domains: { async list() { return []; }, async get() { return null; } },
  runtime: { async status() { return Response.json({}); }, async health() { return Response.json({}); } },
  architect: { async topology() { return Response.json({}); } },
};
const call = (path: string, method = "GET") => gateway.fetch(new Request(`https://portal.test${path}`, { method }), { services });

describe("module catalog API", () => {
  it("lists and resolves declared modules without changing catalog values", async () => {
    const list = await (await call("/api/modules")).json();
    expect(list).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "MAX-SIM", availability: "READ_ONLY", usedBy: ["MAX-GAMES"] }),
      expect.objectContaining({ id: "MAX-PHYSICS", availability: "PLANNED" }),
    ]));
    expect(await (await call("/api/modules/max-sim")).json()).toMatchObject({ id: "MAX-SIM" });
    expect((await call("/api/modules/missing")).status).toBe(404);
    expect((await call("/api/modules", "POST")).status).toBe(405);
  });
});
