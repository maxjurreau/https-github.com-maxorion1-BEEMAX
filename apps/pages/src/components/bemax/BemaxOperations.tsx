import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { Graph } from "../../api/universe";
import type { SystemHealth } from "../../types";
import { useApi } from "../../hooks/useApi";
import type { ModuleManifest } from "../../types/module";

const getTopology = (signal: AbortSignal) => api<Graph>("/api/topology", { signal });
const getRuntimeHealth = (signal: AbortSignal) => api<SystemHealth>("/api/runtime/health", { signal });
const getIcvs = (signal: AbortSignal) => api<{ id: string; name: string; state: string }[]>("/api/icvs", { signal });
const getModules = (signal: AbortSignal) => api<ModuleManifest[]>("/api/modules", { signal });
const getProvenance = (signal: AbortSignal) => api<{ id: string; type: string; entityId: string }[]>("/api/provenance", { signal });

function statusTone(status: string): string {
  const value = status.trim().toUpperCase();
  if (["RUNNING", "CONNECTED", "HEALTHY", "OPERATIONAL"].includes(value)) return "is-healthy";
  if (["FAILED", "PANICKED", "BLOCKED", "DEGRADED", "ATTENTION"].includes(value)) return "is-attention";
  return "is-unknown";
}

export function BemaxOperations() {
  const topology = useApi(getTopology, 15000);
  const health = useApi(getRuntimeHealth, 15000);
  const icvs = useApi(getIcvs, 15000);
  const modules = useApi(getModules, 30000);
  const provenance = useApi(getProvenance, 15000);
  return <aside className="bemax-operations" aria-label="Runtime and topology">
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>Runtime</h2><Link to="/runtime">Open runtime</Link></div>
      {health.loading && <p role="status">Loading runtime…</p>}
      {health.error && <div role="alert"><p>{health.data ? "Refresh failed; showing the last result." : "Runtime data unavailable."} {health.error}</p><button type="button" onClick={health.reload}>Retry</button></div>}
      {health.data && <>
        <p>Sampled {new Date(health.data.sampledAt).toLocaleString()}</p>
        <ul>{health.data.services.map((service) => <li key={service.name}><strong>{service.name}</strong><span className={statusTone(service.status)}>{service.status}</span></li>)}</ul>
        <p>Runtime health describes stored process states and configured bindings.</p>
      </>}
    </section>
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>ICV runtime</h2></div>
      {icvs.loading && <p role="status">Loading ICVs…</p>}
      {icvs.error && <div role="alert"><p>{icvs.data ? "Refresh failed; showing the last result." : "UNAVAILABLE"} {icvs.error}</p><button type="button" onClick={icvs.reload}>Retry</button></div>}
      {icvs.data && (icvs.data.length ? <ul>{icvs.data.map((icv) => <li key={icv.id}><strong>{icv.name}</strong><span className={statusTone(icv.state)}>{icv.state}</span></li>)}</ul> : <p>No ICVs reported.</p>)}
    </section>
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>Modules</h2><Link to="/beemax/modules">Open catalog</Link></div>
      {modules.loading && <p role="status">Loading modules…</p>}
      {modules.error && <div role="alert"><p>{modules.data ? "Refresh failed; showing the last result." : "UNAVAILABLE"} {modules.error}</p><button type="button" onClick={modules.reload}>Retry</button></div>}
      {modules.data && <><p>Declared catalog; status is not runtime discovery.</p><ul>{modules.data.slice(0, 5).map((module) => <li key={module.id}><strong>{module.name}</strong><span>{module.availability === "READ_ONLY" ? "Recorded data" : "Planned"}</span></li>)}</ul></>}
    </section>
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>Provenance</h2></div>
      {provenance.loading && <p role="status">Loading provenance…</p>}
      {provenance.error && <div role="alert"><p>{provenance.data ? "Refresh failed; showing the last result." : "UNAVAILABLE"} {provenance.error}</p><button type="button" onClick={provenance.reload}>Retry</button></div>}
      {provenance.data && (provenance.data.length ? <ul>{provenance.data.slice(-5).reverse().map((event) => <li key={event.id}><strong>{event.type}</strong><span>{event.entityId}</span></li>)}</ul> : <p>No provenance events recorded.</p>)}
    </section>
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>Universe map</h2><Link to="/portal/twin">Open map</Link></div>
      {topology.loading && <p role="status">Loading topology…</p>}
      {topology.error && <div role="alert"><p>{topology.data ? "Refresh failed; showing the last result." : "Topology unavailable."} {topology.error}</p><button type="button" onClick={topology.reload}>Retry</button></div>}
      {topology.data && <>
        <p>{topology.data.nodes.length} nodes · {topology.data.edges.length} relationships · sampled {new Date(topology.data.sampledAt).toLocaleString()}</p>
        {topology.data.nodes.length ? <ul>{topology.data.nodes.slice(0, 6).map((node) => <li key={node.id}><strong>{node.label}</strong><span className={statusTone(node.status || "")}>{node.kind} · {node.status || "Unknown"}</span></li>)}</ul> : <p>No topology records reported.</p>}
      </>}
    </section>
  </aside>;
}
