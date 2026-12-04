import { Link } from "react-router-dom";
import type { DeclaredTopology } from "../types";
import healthMap from "../../../../../../registries/topology/health-map.json";

export function DeclaredTopologyPanel({ topology }: { topology?: DeclaredTopology }) {
  const positions = new Map(topology?.nodes.map((node, index) => [node.id, 25 + index * 40]) ?? []);
  return <section className="panel"><h2>Declared topology</h2>
    <p>Registry relationships are planned connections; their health is unknown.</p>
    {topology ? <>
      <svg role="img" aria-label="Declared ecosystem topology" viewBox={`0 0 260 ${Math.max(60, topology.nodes.length * 40 + 10)}`}>
        {topology.edges.filter((edge) => positions.has(edge.from) && positions.has(edge.to)).map((edge) =>
          <line key={`${edge.from}:${edge.to}`} x1="24" x2="24" y1={positions.get(edge.from)} y2={positions.get(edge.to)} stroke="currentColor" />)}
        {topology.nodes.map((node) => <g key={node.id}><circle cx="24" cy={positions.get(node.id)} r="5" fill={healthMap[node.status]} />
          <text x="38" y={(positions.get(node.id) ?? 0) + 4} fontSize="12">{node.id}</text></g>)}
      </svg>
      <ul>{topology.nodes.map((node) => <li key={node.id}><strong>{node.id}</strong> · {node.type} · {node.status}</li>)}</ul>
      <h3>Connections</h3>
      <ul>{topology.edges.map((edge) => <li key={`${edge.from}:${edge.to}:${edge.type}`}>{edge.from} → {edge.to} · {edge.type}</li>)}</ul>
      <p>Registry version {topology.version}</p>
    </> : <p>Topology unavailable or loading.</p>}
    <Link to="/portal/twin">Open recorded topology</Link>
  </section>;
}
