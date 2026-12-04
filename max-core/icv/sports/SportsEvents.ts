import type { KernelEvent } from "../../events/EventBus.js";
import { createSportsGame, updateSportsGame, completeSportsGame } from "./SportsGame.js";
import type { SportsGame, SportsGameUpdate } from "./SportsGame.js";

export const SPORTS_GAME_CREATED = "SPORTS.GAME_CREATED";
export const SPORTS_GAME_UPDATED = "SPORTS.GAME_UPDATED";
export const SPORTS_GAME_COMPLETED = "SPORTS.GAME_COMPLETED";
export type SportsEventType = typeof SPORTS_GAME_CREATED | typeof SPORTS_GAME_UPDATED | typeof SPORTS_GAME_COMPLETED;
export interface SportsEventPayload { game: SportsGame; changes?: SportsGameUpdate }
export type SportsEvent = KernelEvent<SportsEventPayload> & { type: SportsEventType };

/** Recompute and compare every recorded state; this does not publish side effects. */
export function replaySportsEvent(previous: SportsGame | undefined, event: SportsEvent): SportsGame {
  const payload = event.payload;
  if (!payload || !payload.game) throw new Error("Missing game snapshot");
  let next: SportsGame;
  if (event.type === SPORTS_GAME_CREATED) {
    if (previous || payload.changes !== undefined) throw new Error("Invalid game creation");
    next = createSportsGame(payload.game);
  } else {
    if (!previous || previous.id !== payload.game.id) throw new Error("Missing game lineage");
    if (event.type === SPORTS_GAME_UPDATED) next = updateSportsGame(previous, payload.changes!);
    else if (event.type === SPORTS_GAME_COMPLETED && payload.changes === undefined) next = completeSportsGame(previous);
    else throw new Error("Invalid sports event");
  }
  for (const key of ["id", "league", "homeTeam", "awayTeam", "status", "homeScore", "awayScore"] as const) {
    if (next[key] !== payload.game[key]) throw new Error(`Game replay diverged at ${key}`);
  }
  return next;
}
