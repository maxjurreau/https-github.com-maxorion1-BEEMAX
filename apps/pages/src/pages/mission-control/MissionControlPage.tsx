import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { AsyncState } from "../../components/AsyncState";
import { useApi } from "../../hooks/useApi";
import type { RegistrySnapshot } from "./types";
import { CommandBar } from "./components/CommandBar";
import { EcosystemOverview } from "./components/EcosystemOverview";
import { ModuleStatusPanel } from "./components/ModuleStatusPanel";
import { ICVStatusPanel } from "./components/ICVStatusPanel";
import { WorkflowPanel } from "./components/WorkflowPanel";
import { HistoricalWorkflowPanel } from "./components/HistoricalWorkflowPanel";
import { DeclaredTopologyPanel } from "./components/DeclaredTopologyPanel";
import { GovernancePanel } from "./components/GovernancePanel";
import { ActivityFeed } from "./components/ActivityFeed";
import { SystemMetricsPanel } from "./components/SystemMetricsPanel";
import "./mission-control.css";
const load = (signal: AbortSignal) => api<RegistrySnapshot>("/api/registries", { signal });
export default function MissionControlPage() {
  const registries = useApi(load, 30000);
  return <section className="page-shell"><div className="page-heading"><div><div className="eyebrow">PORTAL-OS1</div><h1>Mission Control</h1></div></div>
    <EcosystemOverview />
    <AsyncState {...registries} retry={registries.reload} />
    <div className="mission-grid mission-command-grid">
      <DeclaredTopologyPanel topology={registries.data?.topology} />
      <CommandBar />
      {registries.data ? <ICVStatusPanel icvs={registries.data.icvs} /> : <section className="panel"><h2>ICV status</h2><p>Registry unavailable or loading.</p></section>}
    </div>
    {registries.data && <ModuleStatusPanel modules={registries.data.modules} />}
    <WorkflowPanel workflows={registries.data?.workflows} /><HistoricalWorkflowPanel /><ActivityFeed />
    <div className="mission-grid"><GovernancePanel /><SystemMetricsPanel /><section className="panel"><h2>Security &amp; audit</h2><p>Review recorded access failures.</p><Link to="/governor/security">Open security center</Link></section></div>
  </section>;
}
