import { describe, expect, it } from "vitest";
import { ICVSports, Kernel, replaySportsEvent, type SportsEvent, type SportsGame } from "../index.js";

const game: SportsGame = { id: "game-1", homeTeam: "MAX", awayTeam: "OPP", status: "SCHEDULED", homeScore: 0, awayScore: 0 };

describe("ICV-Sports lifecycle", () => {
  it("creates, updates and completes a game while emitting replayable events", async () => {
    const kernel = new Kernel();
    let id = 0;
    const sports = new ICVSports("sports", () => `event-${++id}`, () => 10);
    const events: SportsEvent[] = [];
    for (const type of ["SPORTS.GAME_CREATED", "SPORTS.GAME_UPDATED", "SPORTS.GAME_COMPLETED"]) {
      kernel.events.subscribe(type, async (event) => { events.push(event as SportsEvent); });
    }
    kernel.icvs.register(sports);
    await expect(sports.registerGame(game)).rejects.toThrow("not running");
    await kernel.runtime.start("sports");
    await sports.registerGame(game);
    await sports.updateGame(game.id, { homeScore: 2, awayScore: 1 });
    expect(await sports.completeGame(game.id)).toMatchObject({ status: "COMPLETED", homeScore: 2, awayScore: 1 });
    expect(events.map((event) => event.type)).toEqual(["SPORTS.GAME_CREATED", "SPORTS.GAME_UPDATED", "SPORTS.GAME_COMPLETED"]);
    expect(events.map((event) => event.source)).toEqual(["sports", "sports", "sports"]);
    const replay = events.reduce<SportsGame | undefined>((state, event) => replaySportsEvent(state, event), undefined);
    expect(replay).toEqual(sports.getGame(game.id));
    const snapshot = sports.getGame(game.id)!;
    snapshot.homeScore = 99;
    expect(sports.getGame(game.id)?.homeScore).toBe(2);
    await expect(sports.updateGame(game.id, { homeScore: 3 })).rejects.toThrow("completed");
    await kernel.runtime.stop("sports");
    await expect(sports.completeGame(game.id)).rejects.toThrow("not running");
  });

  it("rejects invalid, duplicate and missing games without emitting events", async () => {
    const kernel = new Kernel();
    const sports = new ICVSports();
    const events: unknown[] = [];
    kernel.events.subscribe("SPORTS.GAME_CREATED", async (event) => { events.push(event); });
    kernel.icvs.register(sports);
    await kernel.runtime.start(sports.id);
    await expect(sports.registerGame({ ...game, homeScore: -1 })).rejects.toThrow("Invalid");
    await sports.registerGame(game);
    await expect(sports.registerGame(game)).rejects.toThrow("exists");
    await expect(sports.updateGame("missing", { homeScore: 1 })).rejects.toThrow("not found");
    await expect(sports.updateGame(game.id, { awayScore: -1 })).rejects.toThrow("Invalid");
    expect(events).toHaveLength(1);
    expect(sports.getGame(game.id)).toEqual(game);
  });
});
