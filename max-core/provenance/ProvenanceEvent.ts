export interface ProvenanceEvent {
  id: string;
  source: string;
  type: string;
  timestamp: number;
  entityId: string;
  payload: unknown;
  dependencies: string[];
  version: string;
}
