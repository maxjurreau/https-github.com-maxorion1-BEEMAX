import { expect, it } from "vitest";
import { Kernel } from "../../../max-core/runtime/index";
import { SportsEvents, SportsICV } from "../src/icvs/sports/index";

it("projects each sports transition into the object registry before publishing", async () => {
  const kernel = new Kernel();
  const sports = new SportsICV(kernel);
  const statuses: unknown[] = [];
  for (const type of Object.values(SportsEvents)) {
    kernel.events.subscribe(type, async () => {
      statuses.push(kernel.objects.get("game")?.state.game);
    });
  }
  await sports.initialize();
  await sports.registerGame({ id: "game", league: "NFL", homeTeam: "Jets", awayTeam: "Bills", status: "SCHEDULED", score: { home: 0, away: 0 } });
  await sports.updateGame("game", { score: { home: 7, away: 3 } });
  await sports.completeGame("game");
  expect(statuses).toMatchObject([
    { status: "SCHEDULED", score: { home: 0, away: 0 } },
    { status: "ACTIVE", score: { home: 7, away: 3 } },
    { status: "FINAL", score: { home: 7, away: 3 } },
  ]);
  await sports.shutdown();
  expect(kernel.runtime.status("SportsICV").state).toBe("STOPPED");
});
