import { describe, expect, it } from "vitest";
import { validateAssignmentTransition, validateIcvTransition } from "../../services/icv-registry/transitions";
describe("ICV administrative lifecycle", () => {
  it("permits only the declared transitions", () => {
    for (const [current, next] of [["inactive", "active"], ["active", "suspended"], ["active", "archived"], ["suspended", "active"], ["suspended", "archived"]])
      expect(validateIcvTransition(current!, next!)).toBe(true);
    for (const [current, next] of [["archived", "active"], ["inactive", "suspended"], ["active", "inactive"], ["unknown", "active"]])
      expect(validateIcvTransition(current!, next!)).toBe(false);
  });
  it("requires assignment lifecycle steps and permits a failed retry", () => {
    for (const [current, next] of [["assigned", "accepted"], ["accepted", "running"], ["running", "completed"], ["running", "failed"], ["failed", "assigned"]])
      expect(validateAssignmentTransition(current!, next!)).toBe(true);
    for (const [current, next] of [["assigned", "running"], ["completed", "assigned"], ["unknown", "running"]])
      expect(validateAssignmentTransition(current!, next!)).toBe(false);
  });
});
