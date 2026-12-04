import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../../api/client";
import { useGovernor } from "../../../layouts/GovernorLayout";
import { createWorkflow } from "../../../api/workflows";
import type { RouteResult } from "../types";

export function CommandBar() {
  const { role } = useGovernor();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<RouteResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setResult(null); setLoading(true);
    try { setResult(await api<RouteResult>("/api/router", { method: "POST", body: JSON.stringify({ message }) })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Routing unavailable"); }
    finally { setLoading(false); }
  }
  async function createDraft() {
    setError(""); setLoading(true);
    try { const workflow = await createWorkflow(message); navigate(`/mission-control/history/${encodeURIComponent(workflow.workflowId)}`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create workflow"); }
    finally { setLoading(false); }
  }
  return <section className="panel"><h2>BEEMAX command bar</h2>
    <p>Preview a route. No workflow is started. <Link to="/portal/bemax">Open BEEMAX chat</Link></p>
    {role === "Governor" ? <form className="mission-command" onSubmit={submit}><label htmlFor="mission-command">Request</label>{" "}
      <input id="mission-command" value={message} maxLength={4000} onChange={(event) => { setMessage(event.target.value); setResult(null); }} />{" "}
      <button disabled={loading || !message.trim()}>{loading ? "Routing…" : "Preview route"}</button></form>
      : <p>Route preview requires Governor access.</p>}
    {error && <p role="alert">{error}</p>}
    {result && <div aria-live="polite">{result.data.routing
      ? <><p>Proposed: {result.data.intent?.action} → {result.data.routing.target_module} → {result.data.routing.target_icv.join(", ")} → {result.data.routing.workflow}.</p>
        <button type="button" disabled={loading} onClick={() => void createDraft()}>Create draft workflow</button></>
      : <p>No route recognised.</p>}</div>}
  </section>;
}
