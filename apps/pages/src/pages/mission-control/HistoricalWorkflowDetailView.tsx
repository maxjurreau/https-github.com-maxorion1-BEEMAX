import { useCallback, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getWorkflowDetail, workflowAction } from "../../api/workflows";
import { AsyncState } from "../../components/AsyncState";
import { useApi } from "../../hooks/useApi";

export default function HistoricalWorkflowDetailView() {
  const { workflowId = "" } = useParams();
  const load = useCallback((signal: AbortSignal) => getWorkflowDetail(workflowId, signal), [workflowId]);
  const state = useApi(load, 15000);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const workflow = state.data?.workflow;
  const action = workflow?.status === "draft" ? "queue" : workflow?.status === "failed" ? "requeue"
    : workflow?.status === "queued" || workflow?.status === "running" ? "cancel"
    : workflow?.status === "completed" || workflow?.status === "cancelled" ? "archive" : undefined;
  async function apply() {
    if (!workflow || !action) return;
    setBusy(true); setError("");
    try { await workflowAction(workflow.workflowId, action, reason); state.reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Action failed"); }
    finally { setBusy(false); }
  }
  return <section className="page-shell"><div className="page-heading"><div><div className="eyebrow">MISSION CONTROL</div><h1>Workflow detail</h1></div></div>
    <Link to="/portal/mission-control">Back to Mission Control</Link>
    <AsyncState {...state} retry={state.reload} />
    {workflow && <>
      <section className="panel"><h2>{workflow.name}</h2><p>{workflow.module} · {workflow.status} · {workflow.progress}%</p>
        <p>Created {workflow.createdAt} by {workflow.createdBy ?? "unknown"} · Correlation {workflow.correlationId}</p>
        <p>Assigned ICVs: {workflow.assignedIcvs.join(", ") || "None"}. No ICV execution is connected.</p>
        {workflow.failedAttempts?.length ? <p>Recorded failed attempts: {workflow.failedAttempts.length}</p> : null}
        {action === "requeue" && <label>Reason for requeue <input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} /></label>}
        {action && <button disabled={busy || (action === "requeue" && !reason.trim())} onClick={() => void apply()}>{busy ? "Updating…" : `${action[0]!.toUpperCase()}${action.slice(1)} workflow`}</button>}
        {error && <p role="alert">{error}</p>}
      </section>
      <section className="panel"><h2>Transition history</h2>
        {state.data?.hasMore && <p>Showing the latest 500 events.</p>}
        {state.data?.transitions.length === 0 && <p>No transitions recorded.</p>}
        <ol>{state.data?.transitions.map((event) => <li key={event.id}>{event.timestamp} · {event.previousStatus ?? "created"} → {event.newStatus} · {event.actor}{event.metadata.reason ? ` · ${event.metadata.reason}` : ""}</li>)}</ol>
      </section>
    </>}
  </section>;
}
