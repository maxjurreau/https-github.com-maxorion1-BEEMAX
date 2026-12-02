import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { BemaxOperations } from "../components/bemax/BemaxOperations";

const checks = [
  ["Kernel", "/api/architect/kernel"],
  ["Event history", "/api/runtime/events"],
  ["Message history", "/api/messages"],
  ["Verification and replay", "/api/architect/provenance"],
] as const;

async function loadCapabilities(signal: AbortSignal) {
  return Promise.all(checks.map(async ([name, path]) => {
    try { return { name, path, data: await api<unknown>(path, { signal }) }; }
    catch (error) { return { name, path, error: error instanceof Error ? error.message : "Unavailable" }; }
  }));
}

export default function Architect() {
  const capabilities = useApi(loadCapabilities, 30000);
  return <section className="page-shell bemax-console">
    <div className="page-heading"><div><div className="eyebrow">GOVERNOR WORKSPACE</div><h1>Architect</h1><p>Inspect the sources currently connected to BEEMAX.</p></div><Link to="/beemax">Back to BEEMAX</Link></div>
    <BemaxOperations />
    <div className="module-grid">
      {capabilities.loading && <p role="status">Checking kernel capabilities…</p>}
      {capabilities.data?.map((capability) => <section className="panel" key={capability.path}>
        <h2>{capability.name}</h2><p className="muted">{capability.path}</p>
        {capability.error ? <p>Unavailable: {capability.error}</p> : <pre>{JSON.stringify(capability.data, null, 2)}</pre>}
      </section>)}
      <section className="panel"><h2>Identity and ontology</h2><p>Kernel registry data is not connected to this workspace.</p><Link to="/portal/institute">Open Institute</Link></section>
    </div>
  </section>;
}
