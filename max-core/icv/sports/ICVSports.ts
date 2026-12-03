import type { ICV } from "../ICV.js";
import type { KernelContext } from "../../runtime/KernelContext.js";
import { copyJson } from "../../state/value.js";
import { createSportsGame, updateSportsGame, completeSportsGame } from "./SportsGame.js";
import type { SportsGame, SportsGameUpdate } from "./SportsGame.js";
import { SPORTS_GAME_CREATED, SPORTS_GAME_UPDATED, SPORTS_GAME_COMPLETED } from "./SportsEvents.js";
import type { SportsEventType, SportsEventPayload } from "./SportsEvents.js";

function uuid(): string {
  const crypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (!crypto?.randomUUID) throw new Error("Host UUID generator required");
  return crypto.randomUUID();
}

/** In-memory lifecycle only; event delivery errors propagate after the game state changes. */
export class ICVSports implements ICV {
  readonly name = "ICV-Sports";
  private context: KernelContext | undefined;
  private stopping = false;
  private readonly games = new Map<string, SportsGame>();
  private readonly pending = new Map<string, Promise<void>>();
  constructor(readonly id = "ICV-Sports", private readonly generateId = uuid, private readonly now = Date.now,
    private readonly project?: (context: KernelContext, game: SportsGame) => void) {}

  async initialize(context: KernelContext): Promise<void> {
    if (this.context) throw new Error("ICV-Sports already initialized");
    this.context = context;
    this.stopping = false;
  }
  async execute(): Promise<void> { this.requireContext(); }
  async shutdown(): Promise<void> {
    this.stopping = true;
    await Promise.allSettled(this.pending.values());
    this.context = undefined;
  }
  getGame(id: string): SportsGame | undefined {
    const game = this.games.get(id);
    return game && copyJson(game);
  }
  snapshotState(): unknown {
    if (this.pending.size) throw new Error("Cannot snapshot games while operations are pending");
    return { games: [...this.games.values()].map((game) => copyJson(game)) };
  }
  restoreState(state: unknown): void {
    if (this.context || this.pending.size || this.games.size) throw new Error("Restore requires a new stopped ICV-Sports");
    if (!state || typeof state !== "object" || !Array.isArray((state as { games?: unknown }).games))
      throw new TypeError("Invalid sports snapshot");
    const restored = new Map<string, SportsGame>();
    for (const candidate of (state as { games: SportsGame[] }).games) {
      if (!candidate || !["SCHEDULED", "IN_PROGRESS", "COMPLETED"].includes(candidate.status))
        throw new TypeError("Invalid sports snapshot game");
      const game = createSportsGame({ ...candidate, status: "SCHEDULED" });
      if (restored.has(game.id)) throw new Error(`Duplicate game: ${game.id}`);
      restored.set(game.id, { ...game, status: candidate.status });
    }
    for (const [id, game] of restored) this.games.set(id, game);
  }
  async registerGame(game: SportsGame): Promise<SportsGame> {
    const input = createSportsGame(game);
    return this.serial(input.id, async () => {
      const context = this.requireContext();
      if (this.games.has(input.id)) throw new Error(`Game already exists: ${input.id}`);
      this.project?.(context, copyJson(input));
      this.games.set(input.id, input);
      await this.emit(context, SPORTS_GAME_CREATED, { game: input });
      return copyJson(input);
    });
  }
  async updateGame(id: string, changes: SportsGameUpdate): Promise<SportsGame> {
    const update = copyJson(changes);
    return this.serial(id, async () => {
      const context = this.requireContext();
      const game = updateSportsGame(this.requireGame(id), update);
      this.project?.(context, copyJson(game));
      this.games.set(id, game);
      await this.emit(context, SPORTS_GAME_UPDATED, { game, changes: update });
      return copyJson(game);
    });
  }
  async completeGame(id: string): Promise<SportsGame> {
    return this.serial(id, async () => {
      const context = this.requireContext();
      const game = completeSportsGame(this.requireGame(id));
      this.project?.(context, copyJson(game));
      this.games.set(id, game);
      await this.emit(context, SPORTS_GAME_COMPLETED, { game });
      return copyJson(game);
    });
  }
  private requireContext(): KernelContext {
    if (!this.context || this.stopping) throw new Error("ICV-Sports is not running");
    return this.context;
  }
  private requireGame(id: string): SportsGame {
    const game = this.games.get(id);
    if (!game) throw new Error(`Game not found: ${id}`);
    return game;
  }
  private async emit(context: KernelContext, type: SportsEventType, payload: SportsEventPayload): Promise<void> {
    await context.events.publish({ id: this.generateId(), type, source: this.id, timestamp: this.now(), payload: copyJson(payload) });
  }
  private serial<T>(id: string, run: () => Promise<T>): Promise<T> {
    const before = this.pending.get(id) ?? Promise.resolve();
    const result = before.then(run);
    const settled = result.then(() => {}, () => {});
    this.pending.set(id, settled);
    void settled.then(() => { if (this.pending.get(id) === settled) this.pending.delete(id); });
    return result;
  }
}
