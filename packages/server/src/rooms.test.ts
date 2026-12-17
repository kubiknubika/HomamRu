import { applyCommand, createGame } from "@homamru/core";
import type { Command, GameState } from "@homamru/core";
import { CONTENT, TEST_ARMY } from "@homamru/core/testkit";
import { describe, expect, it } from "vitest";
import { RoomError, RoomService } from "./rooms.ts";
import type { RoomGrant } from "./rooms.ts";
import { gameSyncForSeat } from "./view.ts";

function start(): GameState {
  const created = createGame(
    {
      id: "server-room",
      name: "Комната",
      terrain: Array.from({ length: 8 }, () => "........"),
      players: [
        {
          kind: "human",
          hero: { x: 0, y: 0, army: TEST_ARMY },
          resources: { gold: 3000, wood: 8, ore: 8 },
        },
        {
          kind: "human",
          hero: { x: 7, y: 7, army: TEST_ARMY },
          resources: { gold: 3000, wood: 8, ore: 8 },
        },
      ],
      objects: [
        { type: "town", x: 0, y: 1, owner: 0, buildings: ["tavern"] },
        { type: "town", x: 7, y: 6, owner: 1, buildings: ["tavern"] },
      ],
    },
    1,
    CONTENT,
  );
  if (!created.ok) throw new Error(created.errors.map((error) => error.message).join("\n"));
  return created.state;
}

function visibleStart(): GameState {
  const state = start();
  return {
    ...state,
    heroes: state.heroes.map((hero) => (hero.owner === 1 ? { ...hero, x: 4, y: 0 } : hero)),
    objects: state.objects.map((object) =>
      object.type === "town" && object.owner === 1 ? { ...object, x: 3, y: 2 } : object,
    ),
  };
}

function guardTurn(): GameState {
  const created = createGame(
    {
      id: "server-battle",
      name: "Проверка боя",
      terrain: Array.from({ length: 8 }, () => "........"),
      players: [
        { kind: "human", hero: { x: 0, y: 0, army: TEST_ARMY } },
        { kind: "human", hero: { x: 7, y: 7, army: TEST_ARMY } },
      ],
      objects: [
        { type: "guard", x: 4, y: 0, creature: "militia", count: 80 },
        { type: "town", x: 0, y: 1, owner: 0, buildings: ["tavern"] },
        { type: "town", x: 7, y: 6, owner: 1, buildings: ["tavern"] },
      ],
    },
    1,
    CONTENT,
  );
  if (!created.ok) throw new Error(created.errors.map((error) => error.message).join("\n"));
  const hero = created.state.heroes[0];
  if (hero === undefined) throw new Error("В партии нет первого героя.");
  const moved = applyCommand(created.state, {
    type: "moveHero",
    player: 0,
    heroId: hero.id,
    path: ["E", "E", "E"],
  });
  if (!moved.ok) throw new Error(moved.message);
  const waited = applyCommand(moved.state, { type: "battleWait", side: 0 });
  if (!waited.ok) throw new Error(waited.message);
  return waited.state;
}

function makeService(createGameState: () => GameState = start): RoomService {
  let tokenIndex = 0;
  const tokens = ["a".repeat(32), "b".repeat(32)];
  return new RoomService({
    createGame: createGameState,
    makeCode: () => "ABCD23",
    makeToken: () => {
      const token = tokens[tokenIndex];
      tokenIndex += 1;
      if (token === undefined) throw new Error("Нет тестового токена.");
      return token;
    },
  });
}

function tokenOf(grant: RoomGrant): string {
  if (grant.token === undefined) throw new Error("Токен не выдан.");
  return grant.token;
}

function expectRoomError(action: () => unknown, code: string): void {
  let caught: unknown;
  try {
    action();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(RoomError);
  expect((caught as RoomError).code).toBe(code);
}

describe("комнаты сетевой игры", () => {
  it("выдаёт отдельные места и хранит только хеш токена", () => {
    const service = makeService();
    const host = service.createRoom("Алиса");
    const guest = service.joinRoom(host.code, "Борис");

    expect(host.seat).toBe(0);
    expect(guest.seat).toBe(1);
    expect(host.room.seats[0]?.tokenHash).not.toBe(tokenOf(host));
    expect(guest.room.seats[1]?.tokenHash).not.toBe(tokenOf(guest));
    expect(service.resumeRoom(host.code, tokenOf(host)).seat).toBe(0);
    expect(service.resumeRoom(host.code, tokenOf(guest)).seat).toBe(1);
    expectRoomError(() => service.joinRoom(host.code, "Третий"), "ROOM_FULL");
  });

  it("запускает партию только создатель после подключения обоих игроков", () => {
    const service = makeService();
    const host = service.createRoom("Алиса");
    expectRoomError(() => service.startGame(host.code, 0, new Set([0])), "WAITING_FOR_PLAYER");
    const guest = service.joinRoom(host.code, "Борис");
    expectRoomError(() => service.startGame(host.code, 1, new Set([0, 1])), "HOST_ONLY");
    expectRoomError(() => service.startGame(host.code, 0, new Set([0])), "WAITING_FOR_PLAYER");

    const update = service.startGame(host.code, 0, new Set([0, 1]));
    expect(update.state.players.map((player) => player.kind)).toEqual(["human", "human"]);
    expect(update.revision).toBe(0);
    expect(service.gameSnapshot(guest.code)?.state).toEqual(update.state);
  });

  it("применяет только команду места, чей сейчас ход, и увеличивает ревизию", () => {
    const service = makeService();
    const host = service.createRoom("Алиса");
    service.joinRoom(host.code, "Борис");
    service.startGame(host.code, 0, new Set([0, 1]));
    const first: Command = { type: "endTurn", player: 0 };
    const next = service.submitCommand(host.code, 0, first, "turn-1");

    expect(next.revision).toBe(1);
    expect(next.state.currentPlayer).toBe(1);
    expect(next.requestId).toBe("turn-1");
    expectRoomError(
      () => service.submitCommand(host.code, 0, { type: "endTurn", player: 0 }, "turn-2"),
      "NOT_YOUR_TURN",
    );
    expectRoomError(
      () => service.submitCommand(host.code, 1, { type: "endTurn", player: 0 }, "turn-3"),
      "WRONG_SEAT",
    );
  });

  it("проверяет сторону боя и продолжает ход охранника по запросу готового клиента", () => {
    const service = makeService(guardTurn);
    const host = service.createRoom("Алиса");
    const guest = service.joinRoom(host.code, "Борис");
    const started = service.startGame(host.code, 0, new Set([0, 1]));
    expect(started.state.battle).not.toBeNull();
    expect(started.battleParticipants).toEqual([0]);
    expect(service.resolveGuardTurns(host.code, guest.seat)).toBeNull();
    expectRoomError(
      () =>
        service.submitCommand(host.code, guest.seat, { type: "battleWait", side: 0 }, "bad-side"),
      "NOT_YOUR_BATTLE",
    );

    const guardUpdate = service.resolveGuardTurns(host.code, host.seat);
    expect(guardUpdate?.revision).toBe(1);
    expect(guardUpdate?.events.length).toBeGreaterThan(0);
    expect(guardUpdate?.state.battle).not.toBeNull();
    expect(service.resolveGuardTurns(host.code, host.seat)).toBeNull();
  });

  it("отдаёт клиенту место-специфичный вид без открытых данных соперника", () => {
    const service = makeService(visibleStart);
    const host = service.createRoom("Алиса");
    service.joinRoom(host.code, "Борис");
    const update = service.startGame(host.code, 0, new Set([0, 1]));
    const view = gameSyncForSeat(update, 0);
    const enemy = update.state.heroes.find((hero) => hero.owner === 1);
    const seenEnemy = view.state.heroes.find((hero) => hero.owner === 1);

    expect(view.state.players[0]?.kind).toBe("human");
    expect(view.state.players[1]?.kind).toBe("computer");
    expect(view.state.players[1]?.resources).toEqual({
      gold: 0,
      wood: 0,
      ore: 0,
      mercury: 0,
      sulfur: 0,
      crystal: 0,
      gems: 0,
    });
    if (seenEnemy === undefined) throw new Error("Видимый герой соперника пропал из снимка.");
    expect(seenEnemy).toMatchObject({
      movement: 0,
      attack: 0,
      defense: 0,
      mana: 0,
      army: [],
      skills: [],
      spells: [],
    });
    const seenTown = view.state.objects.find(
      (object) => object.type === "town" && object.owner === 1,
    );
    if (seenTown?.type !== "town") throw new Error("Видимый город соперника пропал из снимка.");
    expect(seenTown).toMatchObject({ buildings: [], available: [], garrison: [], spells: [] });
    expect(enemy).toBeDefined();
    expect(JSON.stringify(view)).not.toContain(tokenOf(host));
    expect(view.battleActive).toBe(false);
  });
});
