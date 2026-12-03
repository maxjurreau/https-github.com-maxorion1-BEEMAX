import { useState, type FormEvent } from "react";
import { api } from "../../api/client";

interface CreatedGame {
  game: { id: string; league: string; homeTeam: string; awayTeam: string; status: string };
  verification: { valid: boolean; divergence: number };
  storage: "REQUEST_ONLY";
}

export function SportsGameForm({ onClose }: { onClose(): void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CreatedGame>();
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || result) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      setResult(await api<CreatedGame>("/api/sports/games", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(fields)),
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create game");
    } finally {
      setBusy(false);
    }
  }
  return <section className="bemax-response-panel" aria-label="Sports game">
    {result ? <div role="status">
      <h3>Sports game created</h3>
      <p>{result.game.homeTeam} vs {result.game.awayTeam} · {result.game.league}</p>
      <p>Status: {result.game.status} · Provenance: {result.verification.valid && result.verification.divergence === 0 ? "Verified by replay" : "Unverified"}</p>
      <p>Game ID: {result.game.id}. This game was created for this request and is not saved.</p>
    </div> : <form onSubmit={submit}>
      <h3>Create sports game</h3>
      <p>Enter match details. This game is not saved after the request.</p>
      <label>League <input name="league" required maxLength={80} /></label>{" "}
      <label>Home team <input name="homeTeam" required maxLength={80} /></label>{" "}
      <label>Away team <input name="awayTeam" required maxLength={80} /></label>{" "}
      <button type="submit" disabled={busy}>{busy ? "Creating…" : "Create game"}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={busy} onClick={onClose}>{result ? "Close" : "Cancel"}</button>
  </section>;
}
