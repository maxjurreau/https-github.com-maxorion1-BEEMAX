import type { BemaxMemory } from "../../api/bemax";
export function BemaxMemoryPanel({ memories, loading, error }: { memories: BemaxMemory[]; loading?: boolean; error?: string }) {
  return <section className="bemax-side-panel" aria-label="Retrieved memories"><h3>Retrieved Memories</h3>
    {loading && <p role="status">Searching owner-scoped memory…</p>}{error && <p className="bemax-side-panel__error" role="alert">{error}</p>}
    {!loading && !error && memories.length === 0 && <p>No matching memories found.</p>}
    <ul>{memories.map((memory) => <li key={memory.id}><strong>{memory.label}</strong><span>{Math.round(memory.confidence * 100)}% confidence</span><p>{memory.content}</p></li>)}</ul>
  </section>;
}
