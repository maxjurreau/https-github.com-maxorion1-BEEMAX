import { useState } from "react";
import { executeTool } from "../../api/bemax";

export type BemaxToolStatus = "idle" | "running" | "completed" | "failed";
export function BemaxToolPanel({ onStatus }: { onStatus?: (status: BemaxToolStatus) => void }) {
  const [gameId, setGameId] = useState(""); const [status, setStatus] = useState<BemaxToolStatus>("idle"); const [message, setMessage] = useState("");
  async function runMaxSim(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!gameId.trim()) return;
    setStatus("running"); onStatus?.("running"); setMessage("");
    try { const result = await executeTool("max-sim.latest", { gameId: gameId.trim() });
      setStatus(result.success ? "completed" : "failed"); onStatus?.(result.success ? "completed" : "failed");
      setMessage(result.success ? "Latest recorded scenario loaded." : "No completed scenario was returned.");
    } catch (cause) { setStatus("failed"); onStatus?.("failed"); setMessage(cause instanceof Error ? cause.message : "Tool execution failed."); }
  }
  return <section className="bemax-side-panel" aria-label="BEEMAX tools"><h3>Tools</h3>
    <ul className="bemax-tool-list"><li><strong>MAX-SIM</strong><span className={`bemax-tool-status is-${status}`}>{status}</span>
      <form onSubmit={runMaxSim}><label htmlFor="bemax-game-id">Game ID</label><input id="bemax-game-id" value={gameId} maxLength={120} onChange={(event) => setGameId(event.target.value)} placeholder="Recorded game ID" /><button disabled={status === "running" || !gameId.trim()}>{status === "running" ? "Loading…" : "Load latest"}</button></form>
      {message && <p role={status === "failed" ? "alert" : "status"}>{message}</p>}</li>
      <li><strong>Portfolio Tool</strong><span>Portal workspace</span></li><li><strong>Analytics Tool</strong><span>Portal workspace</span></li><li><strong>Marketplace Tool</strong><span>Portal workspace</span></li>
    </ul></section>;
}
