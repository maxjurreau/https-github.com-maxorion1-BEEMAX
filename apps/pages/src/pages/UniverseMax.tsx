import { Link } from "react-router-dom";
import { getEcosystem } from "../api/universe";
import { useApi } from "../hooks/useApi";
import { BemaxOperations } from "../components/bemax/BemaxOperations";

export default function UniverseMax() {
  const ecosystem = useApi(getEcosystem, 30000);
  return <section className="page-shell bemax-console">
    <div className="page-heading"><div><div className="eyebrow">UNIVERSE-MAX</div><h1>Universe workspace</h1><p>Available ecosystem evidence and links to operational workspaces.</p></div><Link to="/beemax">Back to BEEMAX</Link></div>
    <div className="module-grid">
      <section className="panel"><h2>D1 · Data</h2>
        {ecosystem.loading && <p role="status">Loading ecosystem data…</p>}
        {ecosystem.error && <p role="alert">Ecosystem data unavailable: {ecosystem.error}</p>}
        {ecosystem.data && <p>{ecosystem.data.divisions.length} divisions · {ecosystem.data.products.length} products · sampled {new Date(ecosystem.data.sampledAt).toLocaleString()}</p>}
        <Link to="/portal/ecosystem">Explore ecosystem</Link>
      </section>
      <section className="panel"><h2>D2 · Structure</h2><p>Inspect the recorded product relationships.</p><Link to="/portal/twin">Open universe map</Link></section>
      <section className="panel"><h2>D3 · Operators</h2><p>Inspect execution workers and recorded operations.</p><Link to="/portal/workers">Open execution workers</Link></section>
      <section className="panel"><h2>D4 · Dynamics</h2><p>Inspect recorded simulations and runtime state.</p><Link to="/portal/max-sim">Open MAX-SIM</Link></section>
      <section className="panel"><h2>D5 · Constraints</h2><p>Review the existing approval queue.</p><Link to="/portal/approvals">Open approvals</Link></section>
      <section className="panel"><h2>D6 · Integrated State</h2><p>The integrated Universe-MAX data, render, view and simulation services are not configured.</p></section>
    </div>
    <BemaxOperations />
  </section>;
}
