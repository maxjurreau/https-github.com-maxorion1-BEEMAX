import { describe, expect, it } from "vitest";
import { CapabilityResolutionError, resolveCapability, type CapabilityRegistration } from "../../apps/worker/src/icvs/capability-resolver";

const registry = (record: CapabilityRegistration | null) => ({ get: async (id: string) => record?.id === id ? record : null });
const research: CapabilityRegistration = { id: "research-icv", role: "research", status: "active" };

describe("deterministic capability resolution", () => {
  it("resolves only an active matching registration", async () => {
    expect(await resolveCapability(registry(research), "research")).toEqual({ capability: "research", icvId: "research-icv" });
    await expect(resolveCapability(registry({ ...research, role: "other" }), "research")).rejects.toMatchObject({ code: "ASG_004" });
    await expect(resolveCapability(registry(null), "research")).rejects.toMatchObject({ code: "ASG_004" });
    await expect(resolveCapability(registry(research), "unknown")).rejects.toBeInstanceOf(CapabilityResolutionError);
  });
  it("rejects inactive, suspended and archived ICVs", async () => {
    for (const status of ["inactive", "suspended"] as const)
      await expect(resolveCapability(registry({ ...research, status }), "research")).rejects.toMatchObject({ code: "ICV_001" });
    await expect(resolveCapability(registry({ ...research, status: "archived" }), "research")).rejects.toMatchObject({ code: "ICV_003" });
  });
});
