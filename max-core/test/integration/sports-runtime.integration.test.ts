import { expect, it } from "vitest";
import { ICVSports, Kernel, ProvenanceRecorder, replaySportsEvent,
  type SportsEvent, type SportsGame } from "../../index.js";

it("coordinates a sports ICV, records lineage, and replays every game transition", async () => {
  const kernel = new Kernel();
  const recorder = new ProvenanceRecorder();
  let next = 0;
  const sports = new ICVSports("sports", () => `event-${++next}`, () => 123);
  for (const type of ["SPORTS.GAME_CREATED", "SPORTS.GAME_UPDATED", "SPORTS.GAME_COMPLETED"]) {
    kernel.events.subscribe(type, async (raw) => {
      const event = raw as SportsEvent;
      const entityId = event.payload.game.id;
      const previous = recorder.list(entityId).at(-1);
      recorder.record({ ...event, entityId, dependencies: previous ? [previous.id] : [], version: "1.0.0" });
    });
  }
  kernel.icvs.register(sports);
  await kernel.runtime.start(sports.id);
  await sports.registerGame({ id: "game", league: "NFL", homeTeam: "MAX", awayTeam: "OPP", status: "SCHEDULED", homeScore: 0, awayScore: 0 });
  await sports.updateGame("game", { homeScore: 3 });
  await sports.completeGame("game");
  expect(recorder.list("game")).toHaveLength(3);
  expect(sports.getGame("game")?.league).toBe("NFL");
  const replay = (state: SportsGame | undefined, event: Parameters<typeof recorder.record>[0]) =>
    replaySportsEvent(state, event as SportsEvent);
  expect(recorder.verify("game", replay)).toEqual({ valid: true, divergence: 0 });
  const altered = new ProvenanceRecorder();
  const records = recorder.list("game");
  (records[1]!.payload as SportsEvent["payload"]).game.homeScore = 100;
  records.forEach((record) => altered.record(record));
  expect(altered.verify("game", replay)).toMatchObject({ valid: false, divergence: 1 });
});
