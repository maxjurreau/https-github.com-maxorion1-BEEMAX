import type { ModuleManifest } from "../types/module";

export function ModuleGraph({ modules }: { modules: ModuleManifest[] }) {
  const games = modules.filter((module) => module.usedBy.includes("MAX-GAMES"));
  return <section className="panel" aria-labelledby="module-graph-title">
    <h2 id="module-graph-title">MAX-GAMES module map</h2>
    <p className="muted">Planned MAX-GAMES module dependencies from the catalog. Connections do not indicate live runtime health.</p>
    {games.length ? <ul className="module-graph">
      <li><strong>MAX-GAMES</strong></li>
      {games.map((module) => <li key={module.id}>↳ {module.name} <span>{module.availability === "READ_ONLY" ? "Recorded data" : "Planned"}</span></li>)}
    </ul> : <p>No module connections are declared.</p>}
  </section>;
}
