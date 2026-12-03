import { replaySportsEvent, type SportsEvent } from "../icv/sports/SportsEvents.js";
import type { SportsGame } from "../icv/sports/SportsGame.js";
import { ProvenanceRecorder } from "../provenance/ProvenanceRecorder.js";
import { SimulationEngine, type SimulationProvenance } from "../simulation/engine.js";

export interface SportsFeedbackSummary {
  games: number;
  homeWins: number;
  awayWins: number;
  draws: number;
  homePoints: number;
  awayPoints: number;
  sources: { gameId: string; eventIds: string[] }[];
}

export interface SportsFeedbackResult {
  summary: SportsFeedbackSummary;
  simulation: SimulationProvenance<SportsFeedbackSummary>;
  replay: { readonly valid: boolean; readonly divergence: number };
}

function checkedAdd(left: number, right: number): number {
  const sum = left + right;
  if (!Number.isSafeInteger(sum)) throw new RangeError("Sports feedback total exceeds safe integer range");
  return sum;
}

/** Summarize replayable completed game logs; replay establishes consistency, not external truth. */
export function summarizeSportsFeedback(recorder: ProvenanceRecorder, gameIds: readonly string[]): SportsFeedbackResult {
  if (!Array.isArray(gameIds) || !gameIds.length || gameIds.length > 1000 ||
      gameIds.some((id) => typeof id !== "string" || !id.trim()) || new Set(gameIds).size !== gameIds.length)
    throw new TypeError("A nonempty list of unique game IDs is required");

  const inputs = gameIds.map((id) => {
    let game: SportsGame | undefined;
    const verification = recorder.verify<SportsGame>(id, (state, event) => {
      const replayed = replaySportsEvent(state, event as SportsEvent);
      if (replayed.id !== id) throw new Error("Game identity does not match provenance");
      game = replayed;
      return replayed;
    });
    if (!verification.valid || !game || game.status !== "COMPLETED")
      throw new Error(`Game ${id} must have a complete replayable history`);
    const finalGame = game as SportsGame;
    return { gameId: id, homeScore: finalGame.homeScore, awayScore: finalGame.awayScore,
      eventIds: recorder.list(id).map((event) => event.id) };
  });

  const engine = new SimulationEngine<SportsFeedbackSummary>({
    id: "sports-feedback-summary", version: "1.0.0", confidence: 0,
    // Each tick records its own source event IDs in its input and output.
    dependencies: [],
    initial: { games: 0, homeWins: 0, awayWins: 0, draws: 0, homePoints: 0, awayPoints: 0, sources: [] },
    step: (state, context) => {
      const { gameId, homeScore, awayScore, eventIds } = context.inputs;
      if (typeof gameId !== "string" || typeof homeScore !== "number" || typeof awayScore !== "number" ||
          !Number.isSafeInteger(homeScore) || homeScore < 0 || !Number.isSafeInteger(awayScore) || awayScore < 0 ||
          !Array.isArray(eventIds) || !eventIds.every((id) => typeof id === "string"))
        throw new TypeError("Invalid sports feedback input");
      return {
        games: checkedAdd(state.games, 1), homeWins: checkedAdd(state.homeWins, Number(homeScore > awayScore)),
        awayWins: checkedAdd(state.awayWins, Number(awayScore > homeScore)), draws: checkedAdd(state.draws, Number(homeScore === awayScore)),
        homePoints: checkedAdd(state.homePoints, homeScore), awayPoints: checkedAdd(state.awayPoints, awayScore),
        sources: [...state.sources, { gameId, eventIds: [...eventIds] }],
      };
    },
  });
  for (const input of inputs) engine.advance(input);
  return { summary: engine.snapshot, simulation: engine.exportProvenance(), replay: engine.verifyReplay() };
}
