import type { BemaxMemory, WebSource } from "../../api/bemax";
export interface BemaxResponsePanelProps { response: string; confidence?: number; evidence?: BemaxMemory[]; webSources?: WebSource[]; loading?: boolean; error?: string; onRetry?: () => void; }
export function BemaxResponsePanel({ response, confidence, evidence = [], webSources, loading = false, error, onRetry }: BemaxResponsePanelProps) {
  return <section className="bemax-response-panel" aria-label="BEEMAX response" aria-live="polite"><h3>Response</h3>
    {loading ? <p role="status">Processing request…</p> : response ? <p className="bemax-response-panel__text">{response}</p> : <p className="bemax-response-panel__empty">Responses will appear here.</p>}
    {confidence !== undefined && <p className="bemax-response-panel__confidence">Confidence: {Math.round(confidence * 100)}%</p>}
    {evidence.length > 0 && <div><h4>Evidence</h4><ul>{evidence.map((item) => <li key={item.id}>{item.label}</li>)}</ul></div>}
    {webSources && <div><h4>Web search sources</h4>{webSources.length ? <ul>{webSources.map((source) => <li key={source.id}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a><p>{source.snippet}</p>{source.pageStatus === "read" ? <details><summary>Page text read{source.truncated ? " (excerpt)" : ""}</summary><p>{source.pageText}</p></details> : source.pageStatus === "unavailable" ? <p>Page unavailable; showing search snippet.</p> : source.pageStatus === "not_attempted" ? <p>Page not read; showing search snippet.</p> : null}</li>)}</ul> : <p>No web sources found.</p>}</div>}
    {error && <div className="bemax-hud__error" role="alert"><strong>BEEMAX API failure:</strong> {error}{onRetry && <button type="button" onClick={onRetry}>Retry</button>}</div>}
  </section>;
}
