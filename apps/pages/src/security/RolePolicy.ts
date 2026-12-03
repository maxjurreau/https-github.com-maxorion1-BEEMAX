export type StaffRole = "Governor" | "Admin" | "Operator" | "Read Only";

export interface RolePolicy {
  canViewDomain(id: string): boolean;
  canViewModule(id: string): boolean;
  canConverse: boolean;
  canOperateSimulations: boolean;
  canUseArchitect: boolean;
}

/** UI visibility only; the Worker remains authoritative for every operation. */
export function rolePolicy(role: string): RolePolicy {
  const staff = ["Governor", "Admin", "Operator", "Read Only"].includes(role);
  const governor = role === "Governor";
  return {
    canViewDomain: (id) => staff && Boolean(id.trim()),
    canViewModule: (id) => staff && Boolean(id.trim()),
    canConverse: governor,
    canOperateSimulations: governor,
    canUseArchitect: governor,
  };
}

export function resolveHome(role: string): string {
  return role === "Governor" ? "/beemax" : "/portal/ecosystem";
}
