export interface Relationship {
  targetId: string;
  relationType: string;
  metadata?: Record<string, unknown>;
}
