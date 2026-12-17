import type { BattleEvent, Command, GameEvent, GameState } from "@homamru/core";
import type { MultiplayerGameSync } from "@homamru/data";
import type { SessionSnapshot } from "../game/sessionTypes.ts";
import { summaryOf } from "../game/messages.ts";

export interface MultiplayerSessionControl {
  readonly seat: 0 | 1;
  readonly submitCommand: (command: Command) => string | null;
  readonly battleReady: () => boolean;
}

interface SessionSyncPort {
  getSnapshot(): SessionSnapshot;
  publish(
    changes: Partial<SessionSnapshot>,
    events?: readonly GameEvent[],
    before?: GameState,
  ): void;
  setOpening(events: readonly BattleEvent[]): void;
  setAfterBattle(
    value: { readonly events: readonly GameEvent[]; readonly before: GameState } | null,
  ): void;
}

export class MultiplayerSessionSync {
  private revision = -1;
  private readonly pending = new Map<string, number>();

  constructor(
    private readonly control: MultiplayerSessionControl,
    private readonly port: SessionSyncPort,
  ) {}

  send(command: Command): boolean {
    const current = this.port.getSnapshot();
    if (current.multiplayer?.pending === true) return false;
    const requestId = this.control.submitCommand(command);
    if (requestId === null) return false;
    this.pending.set(requestId, this.revision);
    this.port.publish({
      multiplayer: {
        seat: this.control.seat,
        pending: true,
        waitingForBattle: current.multiplayer?.waitingForBattle ?? false,
      },
    });
    return true;
  }

  apply(update: MultiplayerGameSync): void {
    if (update.revision < this.revision) return;
    const current = this.port.getSnapshot();
    const before = current.state;
    const fresh = update.revision > this.revision;
    const events = fresh ? update.events : [];
    for (const [requestId, sentAt] of this.pending) {
      if (requestId === update.requestId || update.revision > sentAt)
        this.pending.delete(requestId);
    }
    this.revision = Math.max(this.revision, update.revision);
    if (fresh && update.opening.length > 0) this.port.setOpening(update.opening);
    const summary = summaryOf(events, before);
    if (summary !== null) {
      this.port.setAfterBattle({
        events: events.filter((event) => event.type !== "battle"),
        before,
      });
    }
    const waitingForBattle =
      update.battleActive && !update.battleParticipants.includes(this.control.seat);
    this.port.publish(
      {
        state: update.state,
        selection: null,
        inspected: null,
        multiplayer: {
          seat: this.control.seat,
          pending: this.pending.size > 0,
          waitingForBattle,
        },
        ...(update.state.currentPlayer === this.control.seat
          ? {}
          : { townId: null, townList: false }),
        ...(summary === null ? {} : { summary }),
      },
      events,
      before,
    );
    const battleState = update.state.battle?.state ?? update.battleState;
    const battleEvents = events.flatMap((event) => (event.type === "battle" ? [event.event] : []));
    if (current.battle !== null && battleState !== null) {
      current.battle.applyServerUpdate?.(battleState, battleEvents);
    }
  }

  reject(requestId: string): void {
    if (!this.pending.delete(requestId)) return;
    const current = this.port.getSnapshot();
    this.port.publish({
      multiplayer: {
        seat: this.control.seat,
        pending: this.pending.size > 0,
        waitingForBattle: current.multiplayer?.waitingForBattle ?? false,
      },
    });
  }
}
