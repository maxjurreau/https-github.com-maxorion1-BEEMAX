import type { SportsGame } from "./SportsGame.js";

export interface SportsContract {
  initialize(): Promise<void>;
  registerGame(game: SportsGame): Promise<void>;
  updateGame(gameId: string, update: Partial<SportsGame>): Promise<void>;
  completeGame(gameId: string): Promise<void>;
  shutdown(): Promise<void>;
}
