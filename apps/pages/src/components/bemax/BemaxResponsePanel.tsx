import type { BemaxMemory } from "../../api/bemax";
export interface BemaxResponsePanelProps { response: string; confidence?: number; evidence?: BemaxMemory[]; loading?: boolean; error?: string; onRetry?: () => void; }
export function BemaxResponsePanel({ response, confidence, evidence = [], loading = false, error, onRetry }: BemaxResponsePanelProps) {
  return <section className="bemax-response-panel" aria-label="BEEMAX response" aria-live="polite"><h3>Response</h3>
    {loading ? <p role="status">Processing request…</p> : response ? <p className="bemax-response-panel__text">{response}</p> : <p className="bemax-response-panel__empty">Responses will appear here.</p>}
    {confidence !== undefined && <p className="bemax-response-panel__confidence">Confidence: {Math.round(confidence * 100)}%</p>}
    {evidence.length > 0 && <div><h4>Evidence</h4><ul>{evidence.map((item) => <li key={item.id}>{item.label}</li>)}</ul></div>}
    {error && <div className="bemax-hud__error" role="alert"><strong>BEEMAX API failure:</strong> {error}{onRetry && <button type="button" onClick={onRetry}>Retry</button>}</div>}
  </section>;
}
