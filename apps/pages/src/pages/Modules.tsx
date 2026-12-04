import { Link } from "react-router-dom";
import { api } from "../api/client";
import { AsyncState } from "../components/AsyncState";
import { ModuleGraph } from "../components/ModuleGraph";
import { useApi } from "../hooks/useApi";
import { useGovernor } from "../layouts/GovernorLayout";
import { ModuleRegistry } from "../modules/registry";
import { rolePolicy } from "../security/RolePolicy";
import type { ModuleCategory, ModuleManifest } from "../types/module";

const load = (signal: AbortSignal) => api<ModuleManifest[]>("/api/modules", { signal });
const categories: ModuleCategory[] = ["FOUNDATION", "COMPUTATION", "INTELLIGENCE"];

export default function Modules() {
  const state = useApi(load);
  const { role } = useGovernor();
  const policy = rolePolicy(role);
  const registry = new ModuleRegistry();
  for (const module of state.data ?? []) {
    if (policy.canViewModule(module.id)) registry.register(module);
  }
  const modules = registry.list();
  return <section className="page-shell">
    <Link to="/beemax">← BEEMAX</Link>
    <div className="page-heading"><div><div className="eyebrow">BEEMAX · CATALOG</div><h1>Modules<span className="title-dot">.</span></h1><p>Explore declared modules and their connections.</p></div></div>
    <AsyncState {...state} retry={state.reload} />
    {state.data && <>
      <ModuleGraph modules={modules} />
      {categories.map((category) => <section className="panel module-category" key={category}>
        <h2>{category}</h2>
        <div className="module-list">
          {modules.filter((module) => module.category === category).map((module) => <article className="module-card" key={module.id}>
            <strong>{module.name}</strong>
            <span>{module.availability === "READ_ONLY" ? "Recorded data available" : "Planned"}</span>
            <p>{module.description}</p>
            <small>Owner: {module.owners.length ? module.owners.join(", ") : "Not declared"} · Dependencies: {module.dependencies.length ? module.dependencies.join(", ") : "None declared"}</small>
            {module.id === "MAX-SIM" && <p><Link to="/portal/max-sim">View recorded scenarios →</Link></p>}
          </article>)}
        </div>
      </section>)}
    </>}
  </section>;
}
