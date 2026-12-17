import { createServer } from "node:http";
import { createGame } from "@homamru/core";
import type { GameState } from "@homamru/core";
import { CONTENT, TEST_ARMY } from "@homamru/core/testkit";
import type { MultiplayerServerMessage } from "@homamru/data";
import { WebSocket } from "ws";
import { describe, expect, it } from "vitest";
import { RoomService } from "./rooms.ts";
import { attachTransport } from "./transport.ts";
import type { RoomPersistence } from "./persistence.ts";

interface Waiter {
  readonly matches: (message: MultiplayerServerMessage) => boolean;
  readonly resolve: (message: MultiplayerServerMessage) => void;
  readonly reject: (error: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
}

interface MessageQueue {
  readonly messages: MultiplayerServerMessage[];
  readonly waiters: Waiter[];
}

interface TestConnection {
  readonly socket: WebSocket;
  readonly waitFor: (
    matches: (message: MultiplayerServerMessage) => boolean,
  ) => Promise<MultiplayerServerMessage>;
}

function guardEncounter(): GameState {
  const created = createGame(
    {
      id: "battle-encounter-transport",
      name: "Сетевая встреча с охранником",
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
  return created.state;
}

function createMessageQueue(socket: WebSocket): MessageQueue {
  const queue: MessageQueue = { messages: [], waiters: [] };
  socket.on("message", (data) => {
    const text = Buffer.isBuffer(data) ? data.toString("utf8") : String(data);
    const message = JSON.parse(text) as MultiplayerServerMessage;
    const index = queue.waiters.findIndex((waiter) => waiter.matches(message));
    const [waiter] = index < 0 ? [] : queue.waiters.splice(index, 1);
    if (waiter === undefined) {
      queue.messages.push(message);
      return;
    }
    if (waiter.timer !== undefined) clearTimeout(waiter.timer);
    waiter.resolve(message);
  });
  return queue;
}

function waitFor(
  queue: MessageQueue,
  matches: (message: MultiplayerServerMessage) => boolean,
): Promise<MultiplayerServerMessage> {
  const index = queue.messages.findIndex(matches);
  const [message] = index < 0 ? [] : queue.messages.splice(index, 1);
  if (message !== undefined) return Promise.resolve(message);
  return new Promise((resolve, reject) => {
    const waiter: Waiter = { matches, resolve, reject };
    waiter.timer = setTimeout(() => {
      const waiterIndex = queue.waiters.indexOf(waiter);
      if (waiterIndex >= 0) queue.waiters.splice(waiterIndex, 1);
      reject(new Error("Не дождались сетевого сообщения."));
    }, 3000);
    queue.waiters.push(waiter);
  });
}

async function connect(url: string): Promise<TestConnection> {
  const socket = new WebSocket(url);
  const queue = createMessageQueue(socket);
  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => reject(error);
    socket.once("open", () => {
      socket.off("error", onError);
      resolve();
    });
    socket.once("error", onError);
  });
  return { socket, waitFor: (matches) => waitFor(queue, matches) };
}

function send(socket: WebSocket, request: Readonly<Record<string, unknown>>): void {
  socket.send(JSON.stringify(request));
}

describe("WebSocket-синхронизация боя с карты", () => {
  it("открывает бой участнику, скрывает его от соперника и запрещает чужую сторону", async () => {
    const httpServer = createServer();
    const service = new RoomService({ createGame: guardEncounter, makeCode: () => "ABCD23" });
    const persistence: RoomPersistence = { save: () => {}, wait: async () => {} };
    const webSockets = attachTransport(httpServer, service, persistence, []);
    const sockets: WebSocket[] = [];
    await new Promise<void>((resolve, reject) => {
      httpServer.once("error", reject);
      httpServer.listen(0, "127.0.0.1", resolve);
    });
    const address = httpServer.address();
    if (address === null || typeof address === "string") throw new Error("Нет адреса сервера.");
    const url = `ws://127.0.0.1:${address.port}/multiplayer`;

    try {
      const host = await connect(url);
      sockets.push(host.socket);
      await host.waitFor((message) => message.type === "hello");
      const hostGrantPromise = host.waitFor((message) => message.type === "room");
      send(host.socket, { type: "createRoom", name: "Алиса" });
      const hostGrant = await hostGrantPromise;
      if (hostGrant.type !== "room") throw new Error("Комната не создана.");

      const guest = await connect(url);
      sockets.push(guest.socket);
      await guest.waitFor((message) => message.type === "hello");
      const hostSeesGuest = host.waitFor(
        (message) => message.type === "room" && message.room.seats[1]?.name === "Борис",
      );
      const guestGrantPromise = guest.waitFor((message) => message.type === "room");
      send(guest.socket, {
        type: "joinRoom",
        code: hostGrant.room.code,
        name: "Борис",
      });
      await Promise.all([hostSeesGuest, guestGrantPromise]);

      const hostStart = host.waitFor(
        (message) => message.type === "game" && message.game.revision === 0,
      );
      const guestStart = guest.waitFor(
        (message) => message.type === "game" && message.game.revision === 0,
      );
      send(host.socket, { type: "startGame" });
      const [hostInitial, guestInitial] = await Promise.all([hostStart, guestStart]);
      if (hostInitial.type !== "game" || guestInitial.type !== "game") {
        throw new Error("Начальное состояние карты не пришло обоим игрокам.");
      }
      const hero = hostInitial.game.state.heroes.find((candidate) => candidate.owner === 0);
      if (hero === undefined) throw new Error("У создателя комнаты нет героя.");

      const hostBattlePromise = host.waitFor(
        (message) => message.type === "game" && message.game.revision === 1,
      );
      const guestBattlePromise = guest.waitFor(
        (message) => message.type === "game" && message.game.revision === 1,
      );
      send(host.socket, {
        type: "submitCommand",
        requestId: "11111111-1111-4111-8111-111111111111",
        command: {
          type: "moveHero",
          player: 0,
          heroId: hero.id,
          path: ["E", "E", "E"],
        },
      });
      const [hostBattle, guestBattle] = await Promise.all([hostBattlePromise, guestBattlePromise]);
      if (hostBattle.type !== "game" || guestBattle.type !== "game") {
        throw new Error("Начало боя не синхронизировалось между игроками.");
      }
      expect(hostBattle.game.state.battle).not.toBeNull();
      expect(hostBattle.game.battleState).not.toBeNull();
      expect(hostBattle.game.battleParticipants).toEqual([0]);
      expect(guestBattle.game.battleActive).toBe(true);
      expect(guestBattle.game.state.battle).toBeNull();
      expect(guestBattle.game.battleState).toBeNull();
      expect(guestBattle.game.opening).toEqual([]);
      expect(guestBattle.game.events).toEqual([]);

      const rejectedRequestId = "22222222-2222-4222-8222-222222222222";
      const rejectedPromise = guest.waitFor(
        (message) => message.type === "error" && message.requestId === rejectedRequestId,
      );
      send(guest.socket, {
        type: "submitCommand",
        requestId: rejectedRequestId,
        command: { type: "battleWait", side: 0 },
      });
      const rejected = await rejectedPromise;
      if (rejected.type !== "error") throw new Error("Ожидался запрет чужой стороны.");
      expect(rejected.code).toBe("NOT_YOUR_BATTLE");
      expect(rejected.game?.battleState).toBeNull();

      const hostAfterTurn = host.waitFor(
        (message) => message.type === "game" && message.game.revision === 2,
      );
      const guestAfterTurn = guest.waitFor(
        (message) => message.type === "game" && message.game.revision === 2,
      );
      send(host.socket, {
        type: "submitCommand",
        requestId: "33333333-3333-4333-8333-333333333333",
        command: { type: "battleWait", side: 0 },
      });
      const [hostUpdate, guestUpdate] = await Promise.all([hostAfterTurn, guestAfterTurn]);
      if (hostUpdate.type !== "game" || guestUpdate.type !== "game") {
        throw new Error("Ход в бою не синхронизировался между игроками.");
      }
      expect(hostUpdate.game.events.length).toBeGreaterThan(0);
      expect(guestUpdate.game.state.battle).toBeNull();
      expect(guestUpdate.game.battleState).toBeNull();
      expect(guestUpdate.game.events).toEqual([]);
    } finally {
      for (const socket of sockets) socket.terminate();
      await new Promise<void>((resolve) => webSockets.close(() => resolve()));
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});
