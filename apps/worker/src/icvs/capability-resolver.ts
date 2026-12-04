/** A registry record is an administrative declaration, not proof of a running executor. */
export interface CapabilityRegistration { id: string; role: string; status: "inactive" | "active" | "suspended" | "archived" }
export interface CapabilityRegistry { get(id: string): Promise<CapabilityRegistration | null> }
export type ResolutionFailureCode = "ASG_004" | "ICV_001" | "ICV_003";
export class CapabilityResolutionError extends Error {
  constructor(readonly code: ResolutionFailureCode, message: string) { super(message); }
}
const targets = {
  research: { id: "research-icv", role: "research" },
  analysis: { id: "analysis-icv", role: "analysis" },
  writing: { id: "writer-icv", role: "writing" },
} as const;

/** Select only the declared target with a matching active administrative registration. */
export async function resolveCapability(registry: CapabilityRegistry, capability: string): Promise<{ capability: string; icvId: string }> {
  if (!Object.hasOwn(targets, capability)) throw new CapabilityResolutionError("ASG_004", "No matching capability");
  const target = targets[capability as keyof typeof targets];
  const record = await registry.get(target.id);
  if (!record || record.id !== target.id || record.role !== target.role) throw new CapabilityResolutionError("ASG_004", "No matching ICV registration");
  if (record.status === "archived") throw new CapabilityResolutionError("ICV_003", "ICV is archived");
  if (record.status !== "active") throw new CapabilityResolutionError("ICV_001", "ICV is not active");
  return { capability, icvId: record.id };
}

/** A later assignment must recheck the registration atomically, as its status may change. */
export class D1CapabilityRegistry implements CapabilityRegistry {
  constructor(private readonly db: D1Database) {}
  get(id: string): Promise<CapabilityRegistration | null> {
    return this.db.prepare("SELECT id,role,status FROM icv_registry WHERE id=?").bind(id).first<CapabilityRegistration>();
  }
}
