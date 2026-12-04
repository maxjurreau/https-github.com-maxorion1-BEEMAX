import { expect, it } from "vitest";
import { ICVSports, Kernel, ProvenanceRecorder, summarizeSportsFeedback, type SportsEvent } from "../../index.js";

it("summarizes completed ICV games with replayable simulation and source lineage", async () => {
  const kernel = new Kernel();
  const recorder = new ProvenanceRecorder();
  let next = 0;
  const sports = new ICVSports("sports", () => `event-${++next}`, () => 123);
  for (const type of ["SPORTS.GAME_CREATED", "SPORTS.GAME_UPDATED", "SPORTS.GAME_COMPLETED"]) {
    kernel.events.subscribe(type, async (raw) => {
      const event = raw as SportsEvent;
      const entityId = event.payload.game.id;
      const previous = recorder.list(entityId).at(-1);
      recorder.record({ ...event, entityId, dependencies: previous ? [previous.id] : [], version: "1" });
    });
  }
  kernel.icvs.register(sports);
  await kernel.runtime.start(sports.id);
  await sports.registerGame({ id: "game-1", homeTeam: "A", awayTeam: "B", status: "SCHEDULED", homeScore: 0, awayScore: 0 });
  await sports.updateGame("game-1", { homeScore: 3, awayScore: 1 });
  await sports.completeGame("game-1");
  await sports.registerGame({ id: "game-2", homeTeam: "C", awayTeam: "D", status: "SCHEDULED", homeScore: 0, awayScore: 0 });
  await sports.completeGame("game-2");
  await sports.registerGame({ id: "game-3", homeTeam: "E", awayTeam: "F", status: "SCHEDULED", homeScore: 0, awayScore: 0 });
  await sports.updateGame("game-3", { awayScore: 2 });
  await sports.completeGame("game-3");

  const feedback = summarizeSportsFeedback(recorder, ["game-1", "game-2", "game-3"]);
  expect(feedback.summary).toEqual({ games: 3, homeWins: 1, awayWins: 1, draws: 1, homePoints: 3, awayPoints: 3,
    sources: [{ gameId: "game-1", eventIds: ["event-1", "event-2", "event-3"] }, { gameId: "game-2", eventIds: ["event-4", "event-5"] }, { gameId: "game-3", eventIds: ["event-6", "event-7", "event-8"] }] });
  expect(feedback.simulation.records).toHaveLength(3);
  expect(feedback.simulation.records[0]?.inputs.eventIds).toEqual(["event-1", "event-2", "event-3"]);
  expect(feedback.simulation.records[0]?.output.sources).toEqual([{ gameId: "game-1", eventIds: ["event-1", "event-2", "event-3"] }]);
  expect(feedback.replay).toEqual({ valid: true, divergence: 0 });
  feedback.summary.sources[0]!.eventIds.push("changed");
  expect(feedback.simulation.records[1]?.output.sources[0]?.eventIds).not.toContain("changed");
  expect(() => summarizeSportsFeedback(recorder, ["game-1", "game-1"])).toThrow("unique");
  expect(() => summarizeSportsFeedback(recorder, ["missing"])).toThrow("replayable history");

  const tampered = new ProvenanceRecorder();
  const records = recorder.list("game-1");
  (records[1]!.payload as SportsEvent["payload"]).game.homeScore = 99;
  records.forEach((record) => tampered.record(record));
  expect(() => summarizeSportsFeedback(tampered, ["game-1"])).toThrow("replayable history");
  const unfinished = new ProvenanceRecorder();
  records.slice(0, 1).forEach((record) => unfinished.record(record));
  expect(() => summarizeSportsFeedback(unfinished, ["game-1"])).toThrow("replayable history");
});
