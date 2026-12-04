import type { RegistryEntry } from "../types";
export function ICVStatusPanel({ icvs }: { icvs: RegistryEntry[] }) {
  return <section className="panel"><h2>ICV status</h2><p>Declared units; live runtime status is not connected here.</p><ul>{icvs.map((item) => <li key={item.id}>{item.name ?? item.id} · {item.status}</li>)}</ul></section>;
}
