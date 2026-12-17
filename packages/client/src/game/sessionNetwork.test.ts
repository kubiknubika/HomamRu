import { applyCommand, createGame } from "@homamru/core";
import type { Command, GameState } from "@homamru/core";
import { CONTENT, TEST_ARMY } from "@homamru/core/testkit";
import type { MultiplayerGameSync } from "@homamru/data";
import { describe, expect, it } from "vitest";
import { createMultiplayerSession } from "./sessionMultiplayer.ts";

function start(): GameState {
  const created = createGame(
    {
      id: "network-session",
      name: "Проверка сети",
      terrain: Array.from({ length: 8 }, () => "........"),
      players: [
        { kind: "human", hero: { x: 0, y: 0, army: TEST_ARMY } },
        { kind: "human", hero: { x: 7, y: 7, army: TEST_ARMY } },
      ],
    },
    1,
    CONTENT,
  );
  if (!created.ok) throw new Error(created.errors.map((error) => error.message).join("\n"));
  return created.state;
}

function update(
  state: GameState,
  revision: number,
  options: Partial<MultiplayerGameSync> = {},
): MultiplayerGameSync {
  return {
    revision,
    state,
    events: [],
    battleState: state.battle?.state ?? null,
    opening: [],
    battleParticipants: [],
    battleActive: state.battle !== null,
    ...options,
  };
}

describe("сетевая сессия", () => {
  it("ждёт серверного подтверждения и принимает только авторитетный снимок", () => {
    const initial = start();
    const sent: Command[] = [];
    const session = createMultiplayerSession(initial, {
      seat: 0,
      submitCommand: (command) => {
        sent.push(command);
        return "request-1";
      },
      battleReady: () => true,
    });
    session.applyServerUpdate(update(initial, 0));
    session.tapCell({ x: 1, y: 0 });
    session.tapCell({ x: 1, y: 0 });

    expect(sent).toHaveLength(1);
    expect(session.getSnapshot().multiplayer).toEqual({
      seat: 0,
      pending: true,
      waitingForBattle: false,
    });
    expect(session.getSnapshot().state.heroes[0]?.x).toBe(0);

    const command = sent[0];
    if (command === undefined) throw new Error("Сетевая команда не была отправлена.");
    const result = applyCommand(initial, command);
    if (!result.ok) throw new Error(result.message);
    session.applyServerUpdate(
      update(result.state, 1, { events: result.events, requestId: "request-1" }),
    );
    expect(session.getSnapshot().state).toEqual(result.state);
    expect(session.getSnapshot().multiplayer?.pending).toBe(false);
    expect(session.getSnapshot().state.heroes[0]?.x).toBe(1);
  });

  it("снимает блокировку после отказа команды", () => {
    const initial = start();
    const session = createMultiplayerSession(initial, {
      seat: 0,
      submitCommand: () => "request-2",
      battleReady: () => true,
    });
    session.applyServerUpdate(update(initial, 0));
    session.endTurn();
    expect(session.getSnapshot().multiplayer?.pending).toBe(true);
    session.rejectCommand("request-2");
    expect(session.getSnapshot().multiplayer?.pending).toBe(false);
    expect(session.getSnapshot().state).toBe(initial);
  });

  it("замораживает карту во время боя соперника без пропуска его хода", () => {
    const initial = start();
    const sent: Command[] = [];
    const session = createMultiplayerSession(initial, {
      seat: 0,
      submitCommand: (command) => {
        sent.push(command);
        return "request-3";
      },
      battleReady: () => true,
    });
    session.applyServerUpdate(update(initial, 0));
    session.applyServerUpdate(update(initial, 1, { battleActive: true, battleParticipants: [1] }));
    session.tapCell({ x: 1, y: 0 });
    session.endTurn();

    expect(session.getSnapshot().multiplayer?.waitingForBattle).toBe(true);
    expect(session.getSnapshot().selection).toBeNull();
    expect(sent).toEqual([]);
  });
});
