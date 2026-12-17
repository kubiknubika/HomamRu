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

function start(): GameState {
  const created = createGame(
    {
      id: "transport-room",
      name: "Сетевая проверка",
      terrain: Array.from({ length: 8 }, () => "........"),
      players: [
        { kind: "human", hero: { x: 0, y: 0, army: TEST_ARMY } },
        { kind: "human", hero: { x: 7, y: 7, army: TEST_ARMY } },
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

interface MessageWaiter {
  readonly matches: (message: MultiplayerServerMessage) => boolean;
  readonly resolve: (message: MultiplayerServerMessage) => void;
  readonly reject: (error: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
}

interface MessageQueue {
  readonly messages: MultiplayerServerMessage[];
  readonly waiters: MessageWaiter[];
}

const messageQueues = new WeakMap<WebSocket, MessageQueue>();

function trackMessages(socket: WebSocket): MessageQueue {
  const existing = messageQueues.get(socket);
  if (existing !== undefined) return existing;
  const queue: MessageQueue = { messages: [], waiters: [] };
  messageQueues.set(socket, queue);
  socket.on("message", (data: WebSocket.RawData) => {
    const text = Buffer.isBuffer(data)
      ? data.toString("utf8")
      : Array.isArray(data)
        ? Buffer.concat(data).toString("utf8")
        : Buffer.from(data).toString("utf8");
    const message = JSON.parse(text) as MultiplayerServerMessage;
    const waiterIndex = queue.waiters.findIndex((waiter) => waiter.matches(message));
    const [waiter] = waiterIndex < 0 ? [] : queue.waiters.splice(waiterIndex, 1);
    if (waiter === undefined) {
      queue.messages.push(message);
    } else {
      if (waiter.timer !== undefined) clearTimeout(waiter.timer);
      waiter.resolve(message);
    }
  });
  return queue;
}

function waitForMessage(
  socket: WebSocket,
  matches: (message: MultiplayerServerMessage) => boolean,
): Promise<MultiplayerServerMessage> {
  const queue = trackMessages(socket);
  const messageIndex = queue.messages.findIndex(matches);
  const [message] = messageIndex < 0 ? [] : queue.messages.splice(messageIndex, 1);
  if (message !== undefined) return Promise.resolve(message);
  return new Promise((resolve, reject) => {
    const waiter: MessageWaiter = { matches, resolve, reject };
    waiter.timer = setTimeout(() => {
      const index = queue.waiters.indexOf(waiter);
      if (index >= 0) queue.waiters.splice(index, 1);
      reject(new Error(`Не дождались сообщения: ${matches.toString()}`));
    }, 2500);
    queue.waiters.push(waiter);
  });
}

async function connect(url: string): Promise<WebSocket> {
  const socket = new WebSocket(url);
  trackMessages(socket);
  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => reject(error);
    socket.once("open", () => {
      socket.off("error", onError);
      resolve();
    });
    socket.once("error", onError);
  });
  return socket;
}

function send(socket: WebSocket, request: Readonly<Record<string, unknown>>): void {
  socket.send(JSON.stringify(request));
}

describe("WebSocket-транспорт сетевых комнат", () => {
  it("создаёт комнату, запускает общую партию, сохраняет очередь и возобновляет место", async () => {
    const httpServer = createServer();
    const service = new RoomService({ createGame: start, makeCode: () => "ABCD23" });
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
      sockets.push(host);
      await waitForMessage(host, (message) => message.type === "hello");
      const hostRoomPromise = waitForMessage(host, (message) => message.type === "room");
      send(host, { type: "createRoom", name: "Алиса" });
      const hostGrant = await hostRoomPromise;
      if (hostGrant.type !== "room" || hostGrant.token === undefined) {
        throw new Error("Создателю комнаты не выдали место.");
      }

      const guest = await connect(url);
      sockets.push(guest);
      await waitForMessage(guest, (message) => message.type === "hello");
      const hostSeesGuest = waitForMessage(
        host,
        (message) => message.type === "room" && message.room.seats[1]?.name === "Борис",
      );
      const guestGrantPromise = waitForMessage(guest, (message) => message.type === "room");
      send(guest, { type: "joinRoom", code: hostGrant.room.code, name: "Борис" });
      const [joinedRoom, guestGrant] = await Promise.all([hostSeesGuest, guestGrantPromise]);
      if (
        joinedRoom.type !== "room" ||
        guestGrant.type !== "room" ||
        guestGrant.token === undefined
      ) {
        throw new Error("Второму игроку не выдали отдельное место.");
      }

      const hostStart = waitForMessage(host, (message) => message.type === "game");
      const guestStart = waitForMessage(guest, (message) => message.type === "game");
      send(host, { type: "startGame" });
      const [hostSync, guestSync] = await Promise.all([hostStart, guestStart]);
      if (hostSync.type !== "game" || guestSync.type !== "game") {
        throw new Error("Партия не пришла обоим игрокам.");
      }
      expect(hostSync.game.state.players[0]?.kind).toBe("human");
      expect(hostSync.game.state.players[1]?.kind).toBe("computer");
      expect(guestSync.game.state.players[0]?.kind).toBe("computer");
      expect(guestSync.game.state.players[1]?.kind).toBe("human");

      const requestId = "11111111-1111-4111-8111-111111111111";
      const hostTurn = waitForMessage(
        host,
        (message) => message.type === "game" && message.game.revision === 1,
      );
      const guestTurn = waitForMessage(
        guest,
        (message) => message.type === "game" && message.game.revision === 1,
      );
      send(host, {
        type: "submitCommand",
        requestId,
        command: { type: "endTurn", player: 0 },
      });
      const [hostNext, guestNext] = await Promise.all([hostTurn, guestTurn]);
      if (hostNext.type !== "game" || guestNext.type !== "game") {
        throw new Error("Не пришло подтверждение хода.");
      }
      expect(hostNext.game.state.currentPlayer).toBe(1);
      expect(hostNext.game.requestId).toBe(requestId);
      expect(guestNext.game.state.currentPlayer).toBe(1);

      const hostSeesDisconnect = waitForMessage(
        host,
        (message) => message.type === "room" && message.room.seats[1]?.connected === false,
      );
      guest.close();
      await hostSeesDisconnect;
      const rejected = waitForMessage(
        host,
        (message) => message.type === "error" && message.code === "NOT_YOUR_TURN",
      );
      send(host, {
        type: "submitCommand",
        requestId: "22222222-2222-4222-8222-222222222222",
        command: { type: "endTurn", player: 0 },
      });
      const error = await rejected;
      if (error.type !== "error") throw new Error("Ожидался отказ команды.");
      expect(error.game?.revision).toBe(1);

      const resumed = await connect(url);
      sockets.push(resumed);
      await waitForMessage(resumed, (message) => message.type === "hello");
      const resumedRoom = waitForMessage(
        resumed,
        (message) => message.type === "room" && message.seat === 1,
      );
      const resumedGame = waitForMessage(
        resumed,
        (message) => message.type === "game" && message.game.revision === 1,
      );
      const hostSeesReconnect = waitForMessage(
        host,
        (message) => message.type === "room" && message.room.seats[1]?.connected === true,
      );
      send(resumed, {
        type: "resumeRoom",
        code: hostGrant.room.code,
        token: guestGrant.token,
      });
      const [room, game] = await Promise.all([resumedRoom, resumedGame, hostSeesReconnect]);
      expect(room.type).toBe("room");
      expect(game.type).toBe("game");
    } finally {
      for (const socket of sockets) socket.terminate();
      await new Promise<void>((resolve) => webSockets.close(() => resolve()));
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});
