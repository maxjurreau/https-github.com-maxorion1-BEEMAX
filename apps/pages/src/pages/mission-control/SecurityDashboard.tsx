import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { AsyncState } from "../../components/AsyncState";
import { useApi } from "../../hooks/useApi";
import { SecurityAlertOperations, SecurityAuditPanel, SecurityEscalations, type SecurityAlert } from "./components/SecurityOperations";
import "./mission-control.css";

interface SecuritySummary {
  scope: string;
  lastHour: number;
  lastDay: number;
  common: { resource: string; count: number }[];
  alerts: SecurityAlert[];
  events: { id: string; type: string; actor: string | null; resource: string | null; details: string | null; createdAt: string }[];
}
const load = (signal: AbortSignal) => api<SecuritySummary>("/api/workflows/security", { signal });
export default function SecurityDashboard() {
  const summary = useApi(load, 30000);
  return <section className="page-shell"><div className="page-heading"><div><div className="eyebrow">GOVERNOR</div><h1>Security command center</h1></div><Link to="/governor">Mission Control</Link></div>
    <p>Current coverage: API authentication and authorization denials. Other security activity is not monitored here yet.</p>
    <AsyncState {...summary} retry={summary.reload} />
    {summary.data && <>
      <section className="panel"><h2>Authorization failures</h2><p>Last hour: {summary.data.lastHour} · Last day: {summary.data.lastDay}</p>
        <h3>Most common resources, last day</h3>{summary.data.common.length ? summary.data.common.map((item) => <p key={item.resource}>{item.resource}: {item.count}</p>) : <p>No failures recorded.</p>}
      </section>
      <SecurityAlertOperations alerts={summary.data.alerts} reload={summary.reload} />
      <section className="panel"><h2>Security timeline</h2><p>Most recent 100 recorded events.</p>
        {summary.data.events.length ? summary.data.events.map((event) => <p key={event.id}><time dateTime={event.createdAt}>{event.createdAt}</time> · {event.type} · {event.actor ?? "anonymous"} · {event.resource ?? "—"}</p>) : <p>No events recorded.</p>}
      </section>
    </>}
    <SecurityEscalations />
    <SecurityAuditPanel />
    <div className="mission-grid"><section className="panel"><h2>Refresh token reuse</h2><p>Not monitored: refresh sessions are not configured.</p></section>
      <section className="panel"><h2>Auth rate limits</h2><p>Not monitored: auth rate limiting is not configured.</p></section></div>
  </section>;
}
