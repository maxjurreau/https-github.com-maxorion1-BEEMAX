import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { getWorkflowHistory } from "../../../api/workflows";
import { useApi } from "../../../hooks/useApi";
import { AsyncState } from "../../../components/AsyncState";

export function HistoricalWorkflowPanel() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [module, setModule] = useState("");
  const load = useCallback((signal: AbortSignal) => getWorkflowHistory(page, 25, signal, { status, module: module.trim() }), [page, status, module]);
  const history = useApi(load, 15000);
  return <section className="panel"><h2>Historical workflows</h2>
    <p>Includes current historical states and workflows with recorded failed attempts. Status filters use the current state.</p>
    <label>Status <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
      <option value="">All</option>{["draft", "queued", "running", "review", "completed", "failed", "cancelled", "archived"].map((value) => <option key={value} value={value}>{value}</option>)}
    </select></label>{" "}
    <label>Module <input value={module} maxLength={120} onChange={(event) => { setModule(event.target.value); setPage(1); }} /></label>
    <AsyncState {...history} retry={history.reload} />
    {history.data && <>
      <p>{history.data.total} matching workflows</p>
      {history.data.items.length === 0 && <p>No workflow history recorded.</p>}
      {history.data.items.map((item) => <p key={item.workflowId}><Link to={`/mission-control/history/${encodeURIComponent(item.workflowId)}`}>{item.name}</Link> · {item.module} · {item.status}{item.failedAttempts?.length ? ` · ${item.failedAttempts.length} failed attempt(s)` : ""}</p>)}
      <div><button onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page === 1}>Previous</button>{" "}
        <span>Page {page} of {Math.max(1, history.data.totalPages)}</span>{" "}
        <button onClick={() => setPage((value) => value + 1)} disabled={!history.data.hasMore}>Next</button></div>
    </>}
  </section>;
}
