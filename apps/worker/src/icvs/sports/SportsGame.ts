import type { SportsGame as CoreGame } from "../../../../../max-core/icv/sports/SportsGame.js";

export interface SportsGame {
  id: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  status: "SCHEDULED" | "ACTIVE" | "FINAL";
  score: { home: number; away: number };
}

export function sportsView(game: CoreGame & { league: string }): SportsGame {
  return {
    id: game.id, league: game.league, homeTeam: game.homeTeam, awayTeam: game.awayTeam,
    status: game.status === "IN_PROGRESS" ? "ACTIVE" : game.status === "COMPLETED" ? "FINAL" : "SCHEDULED",
    score: { home: game.homeScore, away: game.awayScore },
  };
}
