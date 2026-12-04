import { Kernel } from "../../../../../max-core/runtime/index.js";
import { ProvenanceRecorder } from "../../../../../max-core/provenance/index.js";
import { replaySportsEvent, type SportsEvent } from "../../../../../max-core/icv/sports/SportsEvents.js";
import type { SportsGame as CoreGame } from "../../../../../max-core/icv/sports/SportsGame.js";
import { SportsICV } from "./SportsICV.js";
import { SportsEvents } from "./SportsEvents.js";
import type { SportsGame } from "./SportsGame.js";

export type SportsMatch = Pick<SportsGame, "league" | "homeTeam" | "awayTeam">;

/** One request owns one runtime. This service does not write to durable storage. */
export async function createSportsMatch(input: SportsMatch) {
  const kernel = new Kernel();
  kernel.modules.register({
    id: "MAX-SPORTS", name: "MAX Sports", version: "1.0.0",
    category: "FOUNDATION", status: "ACTIVE",
    description: "Request-scoped sports game lifecycle",
    capabilities: [{ id: "sports.game.create", name: "Create game", description: "Register and replay a scheduled game" }],
    dependencies: [], routes: ["/api/sports/games"], domains: ["MAX-SPORTS"],
  });
  const recorder = new ProvenanceRecorder();
  const sports = new SportsICV(kernel);
  const id = crypto.randomUUID();
  for (const type of Object.values(SportsEvents)) {
    kernel.events.subscribe(type, async (raw) => {
      const event = raw as SportsEvent;
      const entityId = event.payload.game.id;
      const previous = recorder.list(entityId).at(-1);
      recorder.record({ ...event, entityId, dependencies: previous ? [previous.id] : [], version: "1.0.0" });
    });
  }
  await sports.initialize();
  try {
    await sports.registerGame({ ...input, id, status: "SCHEDULED", score: { home: 0, away: 0 } });
    const game = kernel.objects.get(id)?.state.game as SportsGame | undefined;
    const verification = recorder.verify<CoreGame>(id, (state, event) => replaySportsEvent(state, event as SportsEvent));
    if (!game || !verification.valid) throw new Error("Sports runtime verification failed");
    return { game, verification, provenance: recorder.list(id), storage: "REQUEST_ONLY" as const };
  } finally {
    await sports.shutdown();
  }
}
