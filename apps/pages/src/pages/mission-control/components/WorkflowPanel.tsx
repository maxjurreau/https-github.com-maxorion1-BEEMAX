import { Link } from "react-router-dom";
import { useCallback, useState } from "react";
import { getFactory } from "../../../api/operations";
import { getWorkflows } from "../../../api/workflows";
import { useApi } from "../../../hooks/useApi";
import { AsyncState } from "../../../components/AsyncState";
import type { WorkflowDeclaration } from "../types";
export function WorkflowPanel({ workflows }: { workflows?: WorkflowDeclaration[] }) {
  const runs = useApi(getFactory, 15000);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const cursor = cursors[cursors.length - 1] ?? null;
  const loadWorkflows = useCallback((signal: AbortSignal) => getWorkflows(cursor, signal), [cursor]);
  const tracked = useApi(loadWorkflows, 15000);
  return <section className="panel"><h2>Workflows</h2><p>Declared: {workflows ? workflows.map((w) => `${w.id} (${w.status})`).join(", ") || "None" : "Unavailable or loading"}.</p>
    <h3>Tracked workflows</h3><AsyncState {...tracked} retry={tracked.reload} />
    {tracked.data && <><p>Tracked workflows, page {cursors.length}. Supervised research results appear in workflow details.</p>
      {tracked.data.items.filter((item) => ["draft", "queued", "running", "review"].includes(item.status)).length === 0 && <p>No active workflows on this page.</p>}
      {tracked.data.items.filter((item) => ["draft", "queued", "running", "review"].includes(item.status)).map((item) => <p key={item.workflowId}><Link to={`/mission-control/history/${encodeURIComponent(item.workflowId)}`}>{item.name}</Link> · {item.status} · {item.progress}%</p>)}
      <button type="button" disabled={cursors.length === 1} onClick={() => setCursors((current) => current.slice(0, -1))}>Previous</button>{" "}
      <button type="button" disabled={!tracked.data.hasMore || !tracked.data.nextCursor} onClick={() => { const next = tracked.data?.nextCursor; if (next) setCursors((current) => [...current, next]); }}>Next</button></>}
    <h3>Product factory runs</h3><AsyncState {...runs} retry={runs.reload} />
    {runs.data?.length === 0 && <p>No factory runs.</p>}
    {runs.data?.slice(0, 10).map((r) => <p key={r.id}>{r.name} · {r.stage} · {r.status}</p>)}
    <Link to="/portal/factory">Open product factory</Link></section>;
}
