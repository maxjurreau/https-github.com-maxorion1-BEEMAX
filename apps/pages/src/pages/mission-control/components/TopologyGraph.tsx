import { Link } from "react-router-dom";
import { api } from "../../../api/client";
import type { Graph } from "../../../api/universe";
import { useApi } from "../../../hooks/useApi";
import { AsyncState } from "../../../components/AsyncState";
const load = (signal: AbortSignal) => api<Graph>("/api/twin/graph", { signal });
export function TopologyGraph() {
  const graph = useApi(load, 15000);
  const nodes = graph.data?.nodes.slice(0, 15) ?? [];
  const position = new Map(nodes.map((node, i) => [node.id, { x: 80 + i % 3 * 160, y: 30 + Math.floor(i / 3) * 60 }]));
  return <section className="panel"><h2>Topology map</h2><AsyncState {...graph} retry={graph.reload} />
    {graph.data && <><p>Sampled {graph.data.sampledAt}; showing up to 15 nodes.</p>
      {nodes.length === 0 ? <p>No topology recorded.</p> : <svg role="img" aria-label="Recorded ecosystem relationships" viewBox={`0 0 480 ${Math.max(90, Math.ceil(nodes.length / 3) * 60)}`}>
        {graph.data.edges.filter((edge) => position.has(edge.source) && position.has(edge.target)).map((edge) => <line key={edge.id} x1={position.get(edge.source)!.x} y1={position.get(edge.source)!.y} x2={position.get(edge.target)!.x} y2={position.get(edge.target)!.y} stroke="currentColor" />)}
        {nodes.map((node) => <g key={node.id}><circle cx={position.get(node.id)!.x} cy={position.get(node.id)!.y} r="5" fill="currentColor" /><text x={position.get(node.id)!.x + 8} y={position.get(node.id)!.y} fontSize="10">{node.label.slice(0, 18)}</text></g>)}
      </svg>}<Link to="/portal/twin">Explore topology</Link></>}
  </section>;
}
