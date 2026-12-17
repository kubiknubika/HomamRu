import { townsOf } from "@homamru/core";
import type { Command, GameEvent, GameState, TownState } from "@homamru/core";
import { activeHero, humanOf, sameCell } from "./view.ts";
import type { SessionSnapshot } from "./sessionTypes.ts";

interface TownActionPort {
  readonly getSnapshot: () => SessionSnapshot;
  readonly mapOpen: () => boolean;
  readonly send: (command: Command) => void;
  readonly publish: (
    changes: Partial<SessionSnapshot>,
    events?: readonly GameEvent[],
    before?: GameState,
  ) => void;
  readonly closed: Partial<SessionSnapshot>;
}

export function createTownActions(port: TownActionPort) {
  function myTowns(): TownState[] {
    const state = port.getSnapshot().state;
    return townsOf(state, humanOf(state));
  }

  function sendTown(make: (base: { player: number; townId: string }) => Command): void {
    const snapshot = port.getSnapshot();
    const townId = snapshot.townId ?? myTowns()[0]?.id;
    if (townId !== undefined && port.mapOpen()) {
      port.send(make({ player: humanOf(snapshot.state), townId }));
    }
  }

  function openTownUnderHero(): void {
    const { state } = port.getSnapshot();
    const hero = activeHero(state);
    const town = myTowns().find((candidate) => hero !== undefined && sameCell(hero, candidate));
    if (town !== undefined && port.mapOpen()) {
      port.publish({ ...port.closed, townId: town.id });
    }
  }

  return {
    sendTown,
    openTownUnderHero,
    openTown: () => {
      const towns = myTowns();
      if (towns.length > 0 && port.mapOpen()) {
        port.publish(
          towns.length === 1
            ? { townId: towns[0]?.id ?? null, inspected: null }
            : { townList: true, inspected: null },
        );
      }
    },
    chooseTown: (townId: string) => {
      if (myTowns().some((town) => town.id === townId) && port.mapOpen()) {
        port.publish({ townId, townList: false });
      }
    },
  };
}
