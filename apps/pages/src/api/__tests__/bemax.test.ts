import { afterEach, describe, expect, it, vi } from "vitest";
import { api, apiWithRetry, makeApiError } from "../client";
import { createResearchWorkflow } from "../workflows";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("BEEMAX API reliability", () => {
  it("parses JSON error payloads", () => expect(makeApiError(401, { error: "Sign-in required" }).message).toBe("Sign-in required"));
  it("extracts text errors and does not expose HTML markup", () => {
    expect(makeApiError(502, "Upstream unavailable").message).toBe("Upstream unavailable");
    expect(makeApiError(503, "<!doctype html><title>Error</title>").message).toBe("API Error 503");
  });
  it("handles an HTML API failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>Gateway error</html>", { status: 500, headers: { "Content-Type": "text/html" } })));
    await expect(api("/api/bemax/test")).rejects.toMatchObject({ status: 500 });
  });
  it("retries a transient read and succeeds on the third attempt", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline")).mockResolvedValue(new Response(JSON.stringify({ items: [] }), { headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiWithRetry("/api/bemax/memory?q=test")).resolves.toEqual({ items: [] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it("stops after three failed attempts", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("offline")); vi.stubGlobal("fetch", fetchMock);
    await expect(apiWithRetry("/api/bemax/memory?q=test")).rejects.toThrow("offline");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it("does not retry unauthorized responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } })); vi.stubGlobal("fetch", fetchMock);
    await expect(apiWithRetry("/api/bemax/memory?q=test")).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("submits an explicit research workflow once and never retries an uncertain write", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(createResearchWorkflow("Research regulations")).rejects.toThrow("offline");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/workflows");
    expect(options.method).toBe("POST");
    expect(JSON.parse(options.body as string)).toEqual({ name: "Research regulations", module: "max-sport", type: "research" });
  });
});
