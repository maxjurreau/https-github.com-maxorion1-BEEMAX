import { Kernel } from "../../../../../max-core/runtime/index.js";
import { ICVSports } from "../../../../../max-core/icv/sports/ICVSports.js";
import type { SportsContract } from "./SportsContract.js";
import { sportsView, type SportsGame } from "./SportsGame.js";
import { SportsState } from "./SportsState.js";

export class SportsICV implements SportsContract {
  private readonly icv: ICVSports;

  constructor(private readonly kernel: Kernel) {
    this.icv = new ICVSports("SportsICV", undefined, undefined, ({ registry }, game) => {
      if (!game.league) throw new Error("Sports game requires a league");
      let object = registry.get(game.id);
      if (!object) {
        const identity = kernel.identities.create("SportsGame");
        object = new SportsState({ ...identity, id: game.id });
        registry.register(object);
      } else if (!(object instanceof SportsState)) {
        throw new Error("Game ID already belongs to another object");
      }
      object.updateState("game", sportsView({ ...game, league: game.league }));
    });
    kernel.icvs.register(this.icv);
  }

  initialize() { return this.kernel.runtime.start(this.icv.id); }
  shutdown() { return this.kernel.runtime.stop(this.icv.id); }

  async registerGame(game: SportsGame) {
    if (game.status !== "SCHEDULED") throw new TypeError("New games must be scheduled");
    await this.icv.registerGame({
      id: game.id, league: game.league, homeTeam: game.homeTeam, awayTeam: game.awayTeam,
      status: game.status, homeScore: game.score.home, awayScore: game.score.away,
    });
  }

  async updateGame(gameId: string, update: Partial<SportsGame>) {
    if (!update.score || Object.keys(update).some((key) => key !== "score"))
      throw new TypeError("Only scores can be updated");
    await this.icv.updateGame(gameId, { homeScore: update.score.home, awayScore: update.score.away });
  }

  async completeGame(gameId: string) { await this.icv.completeGame(gameId); }
}
