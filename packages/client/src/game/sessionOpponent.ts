import { computerCommand } from "@homamru/core";
import type { Command, GameEvent, GameState } from "@homamru/core";
import { battleSideOf, computerToMove } from "./view.ts";
import type { SessionSnapshot } from "./sessionTypes.ts";

const SKIP_LIMIT = 10_000;

interface OpponentActionPort {
  readonly enabled: boolean;
  readonly getSnapshot: () => SessionSnapshot;
  readonly apply: (command: Command) => { state: GameState; events: readonly GameEvent[] } | null;
  readonly setState: (state: GameState) => void;
  readonly publish: (
    changes: Partial<SessionSnapshot>,
    events?: readonly GameEvent[],
    before?: GameState,
  ) => void;
  readonly closed: Partial<SessionSnapshot>;
}

export function createOpponentActions(port: OpponentActionPort): {
  readonly opponentStep: () => void;
  readonly skipOpponent: () => void;
} {
  function computerAct(): GameEvent[] | null {
    if (!port.enabled) return null;
    const events: GameEvent[] = [];
    do {
      const { state } = port.getSnapshot();
      const blocked = !computerToMove(state) || battleSideOf(state) !== null;
      const command = blocked ? undefined : computerCommand(state);
      const result = command === undefined ? null : port.apply(command);
      if (result === null) return events.length > 0 ? events : null;
      port.setState(result.state);
      events.push(...result.events.filter((event) => event.type !== "battle"));
    } while (port.getSnapshot().state.battle !== null);
    return events;
  }

  return {
    opponentStep: () => {
      if (!port.enabled) return;
      const before = port.getSnapshot().state;
      const events = port.getSnapshot().battle === null ? computerAct() : null;
      if (events !== null) port.publish(port.closed, events, before);
    },
    skipOpponent: () => {
      if (!port.enabled) return;
      const before = port.getSnapshot().state;
      const all: GameEvent[] = [];
      for (let count = 0; count < SKIP_LIMIT && port.getSnapshot().battle === null; count += 1) {
        const events = computerAct();
        if (events === null) break;
        all.push(...events);
      }
      port.publish(
        port.closed,
        all.filter((event) => event.type !== "heroStepped"),
        before,
      );
    },
  };
}
