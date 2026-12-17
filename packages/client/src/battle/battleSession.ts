/**
 * Бой на экране: состояние боя, выбор игрока и его действия.
 * Здесь нет ни Phaser, ни React, и нет правил боя — они в ядре.
 * Спецификация управления: docs/mechanics/16-battle-screen.md.
 */
import { beforeOpening, cellNote, isSiegeShot, openingLine } from "./battleSiege.ts";
import {
  commanderOf,
  commandingSide,
  applyBattleCommand,
  chooseBattleCommand,
  reachableCells,
} from "@homamru/core";
import type { BattleCommand, BattleEvent, BattleState, Cell, StackState } from "@homamru/core";
import { describeEvents } from "./battleLog.ts";
import { spellStart, spellTap } from "./battleCasting.ts";
import type { SpellSelection } from "./battleCasting.ts";
import { routeOf } from "./battleRoute.ts";

import { HISTORY_LENGTH } from "./battleSessionTypes.ts";
import type {
  BattleListener,
  BattleSession,
  BattleSide,
  BattleSnapshot,
  RemoteBattleControl,
} from "./battleSessionTypes.ts";
import { playerStack, selectEnemy } from "./battleSessionView.ts";

export { HISTORY_LENGTH } from "./battleSessionTypes.ts";
export { attackableTargets, playerStack } from "./battleSessionView.ts";
export type {
  BattleSelection,
  BattleSession,
  BattleSnapshot,
  RemoteBattleControl,
} from "./battleSessionTypes.ts";

function sameCell(a: Cell, b: Cell): boolean {
  return a.col === b.col && a.row === b.row;
}

function stackAt(state: BattleState, cell: Cell): StackState | undefined {
  return state.stacks.find((stack) => stack.count > 0 && sameCell(stack, cell));
}

/**
 * Вызывается с каждой принятой командой боя — и игрока, и компьютера.
 * Бой внутри партии так передаёт команды партии (docs/mechanics/23-map-battle.md).
 */
type OnBattleCommand = (command: BattleCommand) => void;

export function createBattleSession(
  initial: BattleState,
  onCommand?: OnBattleCommand,
  playerSide: BattleSide = 0,
  opening: readonly BattleEvent[] = [],
  remote?: RemoteBattleControl,
): BattleSession {
  // Выстрелы до первого хода: сначала поле показано как до них, потом они проигрываются.
  let pending = opening.filter(isSiegeShot);
  let snapshot: BattleSnapshot = {
    state: pending.length > 0 ? beforeOpening(initial, pending) : initial,
    selection: null,
    locked: true,
    log: openingLine(initial),
    history: [],
    inspected: null,
    note: null,
    playerSide,
  };
  const listeners = new Set<BattleListener>();

  function publish(
    changes: Partial<BattleSnapshot>,
    events: readonly BattleEvent[] = [],
    route: readonly Cell[] = [],
  ): void {
    snapshot = { ...snapshot, ...changes };
    for (const listener of listeners) {
      listener(snapshot, events, route);
    }
  }

  /** Отправляет команду; принятая запирает управление, пока экран показывает события. */
  function send(command: BattleCommand): void {
    if (remote !== undefined) {
      if (remote.submitCommand(command)) {
        publish({ selection: null, locked: true, inspected: null, note: null });
      }
      return;
    }
    const result = applyBattleCommand(snapshot.state, command);
    if (!result.ok) {
      publish({ selection: null });
      return;
    }
    onCommand?.(command);
    const route = routeOf(snapshot.state, command);
    const line = describeEvents(result.events, result.state, playerSide);
    const history = line === "" ? snapshot.history : [...snapshot.history, line];
    publish(
      {
        state: result.state,
        selection: null,
        locked: true,
        inspected: null,
        note: null,
        log: line || snapshot.log,
        history: history.slice(-HISTORY_LENGTH),
      },
      result.events,
      route,
    );
  }

  function tapEnemy(state: BattleState, me: StackState, enemy: StackState): void {
    const { selection } = snapshot;
    if (selection?.kind === "shoot" && selection.targetId === enemy.id) {
      send({ type: "battleShoot", side: playerSide, target: enemy.id });
      return;
    }
    // Клетка удара уже выбрана: касание по врагу подтверждает удар с неё.
    if (
      selection?.kind === "attack" &&
      selection.targetId === enemy.id &&
      selection.from !== null
    ) {
      send({ type: "battleAttack", side: playerSide, target: enemy.id, from: selection.from });
      return;
    }
    publish({ selection: selectEnemy(state, me, enemy) });
  }

  function tapFree(state: BattleState, me: StackState, cell: Cell): void {
    const { selection } = snapshot;
    if (selection?.kind === "attack" && selection.cells.some((from) => sameCell(from, cell))) {
      // Первое касание клетки удара выбирает её, второе — бьёт.
      if (selection.from !== null && sameCell(selection.from, cell)) {
        send({ type: "battleAttack", side: playerSide, target: selection.targetId, from: cell });
      } else {
        publish({ selection: { ...selection, from: cell } });
      }
      return;
    }
    if (selection?.kind === "move" && sameCell(selection.cell, cell)) {
      send({ type: "battleMove", side: playerSide, to: cell });
      return;
    }
    const reachable = [...reachableCells(state, me).values()].some((to) => sameCell(to, cell));
    publish({ selection: reachable ? { kind: "move", cell } : null });
  }

  /** Касание при выбранном заклинании: цель выбирается, повторное касание колдует. */
  function tapSpell(selection: SpellSelection, cell: Cell): void {
    const tapped = spellTap(snapshot.state, playerSide, selection, cell);
    if ("cast" in tapped) {
      send({ type: "battleCast", side: playerSide, spell: selection.spell, ...tapped.cast });
    } else {
      publish({ selection: tapped.selection });
    }
  }

  function simple(type: "battleWait" | "battleDefend" | "battleFlee"): void {
    if (playerStack(snapshot) !== undefined) {
      send({ type, side: playerSide });
    }
  }

  function applyServerUpdate(
    state: BattleState,
    events: readonly BattleEvent[],
    route: readonly Cell[] = [],
  ): void {
    if (remote === undefined) return;
    const line = describeEvents(events, state, playerSide);
    const history = line === "" ? snapshot.history : [...snapshot.history, line];
    publish(
      {
        state,
        selection: null,
        locked: events.length > 0,
        inspected: null,
        note: null,
        log: line || snapshot.log,
        history: history.slice(-HISTORY_LENGTH),
      },
      events,
      route,
    );
    if (events.length === 0) {
      if (state.result !== null || commandingSide(state) === playerSide) {
        publish({ locked: false });
      } else {
        remote.battleReady();
      }
    }
  }

  return {
    ...(remote === undefined ? {} : { applyServerUpdate }),
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    tapCell: (cell) => {
      if (snapshot.inspected !== null || snapshot.note !== null) {
        // Касание убирает показ рассматриваемого отряда или клетки.
        publish({ inspected: null, note: null });
      }
      const me = playerStack(snapshot);
      if (me === undefined) {
        return;
      }
      if (snapshot.selection?.kind === "spell") {
        tapSpell(snapshot.selection, cell);
        return;
      }
      const { state } = snapshot;
      const target = stackAt(state, cell);
      if (target !== undefined && commanderOf(target) !== playerSide) {
        tapEnemy(state, me, target);
      } else if (target === undefined || sameCell(target, me)) {
        // Своя клетка годится для удара с места.
        tapFree(state, me, cell);
      } else {
        publish({ selection: null });
      }
    },
    inspectCell: (cell) => {
      const target = stackAt(snapshot.state, cell);
      const note = target === undefined ? cellNote(snapshot.state, cell, playerSide) : null;
      if (target !== undefined || note !== null) {
        publish({ inspected: target?.id ?? null, note });
      }
    },
    chooseSpell: (id) => {
      const myTurn = playerStack(snapshot) !== undefined;
      const selection = spellStart(snapshot.state, playerSide, myTurn, id);
      if (selection !== null) {
        publish({ selection, inspected: null, note: null });
      }
    },
    cancel: () => {
      publish({ selection: null });
    },
    confirmCast: () => {
      const { selection } = snapshot;
      if (selection?.kind === "spell" && selection.confirm === true && selection.aim) {
        send({ type: "battleCast", side: playerSide, spell: selection.spell, ...selection.aim });
      }
    },
    wait: () => {
      simple("battleWait");
    },
    defend: () => {
      simple("battleDefend");
    },
    flee: () => {
      simple("battleFlee");
    },
    animationDone: () => {
      if (pending.length > 0) {
        const shots = pending;
        pending = [];
        publish({ state: initial }, shots);
        return;
      }
      const { state } = snapshot;
      if (remote !== undefined) {
        if (state.result !== null || commandingSide(state) === playerSide) {
          publish({ locked: false });
        } else {
          remote.battleReady();
        }
        return;
      }
      const command = commandingSide(state) === playerSide ? undefined : chooseBattleCommand(state);
      if (command === undefined) {
        // Ход игрока или бой окончен.
        publish({ locked: false });
        return;
      }
      send(command);
    },
  };
}
