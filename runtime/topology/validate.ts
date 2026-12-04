import nodeTypes from "../../registries/topology/node-types.json";
import edgeTypes from "../../registries/topology/edge-types.json";
import healthMap from "../../registries/topology/health-map.json";

/** Reject incomplete declarations before exposing them as a topology. */
export function validateTopology(value: unknown): void {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid topology");
  const topology = value as Record<string, unknown>;
  if (typeof topology.version !== "string" || !topology.version.trim() || !Array.isArray(topology.nodes) ||
      !Array.isArray(topology.edges) || topology.nodes.length > 1000 || topology.edges.length > 5000) throw new Error("Invalid topology");
  const ids = new Set<string>();
  for (const item of topology.nodes) {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Invalid topology node");
    const node = item as Record<string, unknown>;
    if (typeof node.id !== "string" || !node.id.trim() || ids.has(node.id) ||
        typeof node.type !== "string" || !nodeTypes.types.includes(node.type) ||
        typeof node.status !== "string" || !Object.hasOwn(healthMap, node.status)) throw new Error("Invalid topology node");
    ids.add(node.id);
  }
  const connections = new Set<string>();
  for (const item of topology.edges) {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Invalid topology edge");
    const edge = item as Record<string, unknown>;
    if (typeof edge.from !== "string" || typeof edge.to !== "string" || typeof edge.type !== "string" ||
        !ids.has(edge.from) || !ids.has(edge.to) || !edgeTypes.types.includes(edge.type)) throw new Error("Invalid topology edge");
    const key = JSON.stringify([edge.from, edge.to, edge.type]);
    if (connections.has(key)) throw new Error("Duplicate topology edge");
    connections.add(key);
  }
}
