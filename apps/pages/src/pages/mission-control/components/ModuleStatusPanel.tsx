import type { RegistryEntry } from "../types";
export function ModuleStatusPanel({ modules }: { modules: RegistryEntry[] }) {
  return <section className="panel"><h2>Module status</h2><ul>{modules.map((item) => <li key={item.id}>{item.name ?? item.id} · {item.status} · Health: {item.health?.status ?? "unknown"}</li>)}</ul></section>;
}
