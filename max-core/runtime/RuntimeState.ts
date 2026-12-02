export interface RuntimeState {
  active: boolean;
  startedAt?: number;
  stoppedAt?: number;
  health: "HEALTHY" | "DEGRADED" | "FAILED";
}
