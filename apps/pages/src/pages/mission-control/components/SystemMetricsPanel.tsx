import { getHealth } from "../../../api/operations";
import { useApi } from "../../../hooks/useApi";
import { AsyncState } from "../../../components/AsyncState";
export function SystemMetricsPanel() {
  const health = useApi(getHealth, 15000);
  return <section className="panel"><h2>System health and alerts</h2><AsyncState {...health} retry={health.reload} />
    {health.data && <><p>{health.data.status} · Sampled {health.data.sampledAt}</p><ul>{health.data.services.map((s) => <li key={s.name}>{s.name}: {s.status} · {s.detail}</li>)}</ul></>}
  </section>;
}
