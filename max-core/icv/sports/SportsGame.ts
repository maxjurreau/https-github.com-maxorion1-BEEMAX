export interface SportsGame {
  id: string;
  league?: string;
  homeTeam: string;
  awayTeam: string;
  status: "SCHEDULED" | "IN_PROGRESS" | "COMPLETED";
  homeScore: number;
  awayScore: number;
}

export interface SportsGameUpdate {
  homeScore?: number;
  awayScore?: number;
}

function score(value: number): boolean { return Number.isSafeInteger(value) && value >= 0; }

export function createSportsGame(game: SportsGame): SportsGame {
  if (!game || typeof game.id !== "string" || !game.id.trim() ||
      typeof game.homeTeam !== "string" || !game.homeTeam.trim() ||
      typeof game.awayTeam !== "string" || !game.awayTeam.trim() ||
      (game.league !== undefined && (typeof game.league !== "string" || !game.league.trim())) ||
      game.status !== "SCHEDULED" || !score(game.homeScore) || !score(game.awayScore))
    throw new TypeError("Invalid scheduled game");
  return { id: game.id, homeTeam: game.homeTeam, awayTeam: game.awayTeam,
    ...(game.league === undefined ? {} : { league: game.league }), status: game.status, homeScore: game.homeScore, awayScore: game.awayScore };
}

export function updateSportsGame(game: SportsGame, update: SportsGameUpdate): SportsGame {
  if (game.status === "COMPLETED") throw new Error("Game already completed");
  if (!update || typeof update !== "object" || Object.keys(update).some((key) => key !== "homeScore" && key !== "awayScore") ||
      (update.homeScore === undefined && update.awayScore === undefined) ||
      (update.homeScore !== undefined && !score(update.homeScore)) ||
      (update.awayScore !== undefined && !score(update.awayScore))) throw new TypeError("Invalid game update");
  return { ...game, ...update, status: "IN_PROGRESS" };
}

export function completeSportsGame(game: SportsGame): SportsGame {
  if (game.status === "COMPLETED") throw new Error("Game already completed");
  return { ...game, status: "COMPLETED" };
}
