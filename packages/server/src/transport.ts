import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { multiplayerRequestSchema } from "@homamru/data";
import type {
  MultiplayerGameSync,
  MultiplayerRoomView,
  MultiplayerServerMessage,
} from "@homamru/data";
import { RoomError, RoomService } from "./rooms.ts";
import type { GameUpdate, RoomGrant } from "./rooms.ts";
import type { RoomPersistence } from "./persistence.ts";
import { gameSyncForSeat } from "./view.ts";

interface Peer {
  readonly code: string;
  readonly seat: 0 | 1;
}

interface MessageBudget {
  windowStarted: number;
  count: number;
}

const MAX_MESSAGES_PER_MINUTE = 120;

function send(socket: WebSocket, message: MultiplayerServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function roomKey(code: string, seat: 0 | 1): string {
  return `${code}:${seat}`;
}

function sendGame(socket: WebSocket, update: GameUpdate, seat: 0 | 1): MultiplayerGameSync {
  const game = gameSyncForSeat(update, seat);
  send(socket, { type: "game", game });
  return game;
}

export function attachTransport(
  httpServer: Server,
  service: RoomService,
  persistence: RoomPersistence,
  allowedOrigins: readonly string[],
): WebSocketServer {
  const webSockets = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  const peers = new Map<WebSocket, Peer>();
  const connections = new Map<string, WebSocket>();
  const messageBudgets = new WeakMap<WebSocket, MessageBudget>();

  function roomView(code: string): MultiplayerRoomView {
    const room = service.room(code);
    return {
      code: room.code,
      status: room.state === null ? "waiting" : "playing",
      revision: room.revision,
      seats: [
        {
          seat: 0,
          name: room.seats[0]?.name ?? null,
          connected: connections.has(roomKey(code, 0)),
        },
        {
          seat: 1,
          name: room.seats[1]?.name ?? null,
          connected: connections.has(roomKey(code, 1)),
        },
      ],
    };
  }

  function sendRoom(socket: WebSocket, peer: Peer, token?: string): void {
    send(socket, {
      type: "room",
      room: roomView(peer.code),
      seat: peer.seat,
      ...(token === undefined ? {} : { token }),
    });
  }

  function broadcastRoom(code: string): void {
    for (const [socket, peer] of peers) {
      if (peer.code === code) sendRoom(socket, peer);
    }
  }

  function broadcastGame(code: string, update: GameUpdate): void {
    for (const [socket, peer] of peers) {
      if (peer.code === code) sendGame(socket, update, peer.seat);
    }
  }

  function currentGame(code: string, seat: 0 | 1): MultiplayerGameSync | undefined {
    const update = service.gameSnapshot(code);
    return update === null ? undefined : gameSyncForSeat(update, seat);
  }

  function sendError(
    socket: WebSocket,
    code: string,
    message: string,
    peer?: Peer,
    requestId?: string,
  ): void {
    const game = peer === undefined ? undefined : currentGame(peer.code, peer.seat);
    send(socket, {
      type: "error",
      code,
      message,
      ...(requestId === undefined ? {} : { requestId }),
      ...(game === undefined ? {} : { game }),
    });
  }

  function connectedSeats(code: string): ReadonlySet<0 | 1> {
    const seats = new Set<0 | 1>();
    if (connections.has(roomKey(code, 0))) seats.add(0);
    if (connections.has(roomKey(code, 1))) seats.add(1);
    return seats;
  }

  function attachPeer(socket: WebSocket, grant: RoomGrant): void {
    if (peers.has(socket))
      throw new RoomError("ALREADY_IN_ROOM", "Это соединение уже занято комнатой.");
    const peer: Peer = { code: grant.code, seat: grant.seat };
    const key = roomKey(grant.code, grant.seat);
    const previous = connections.get(key);
    if (previous !== undefined && previous !== socket) {
      previous.close(4001, "This seat was resumed elsewhere");
    }
    peers.set(socket, peer);
    connections.set(key, socket);
    sendRoom(socket, peer, grant.token);
    const update = service.gameSnapshot(grant.code);
    if (update !== null) sendGame(socket, update, grant.seat);
    broadcastRoom(grant.code);
    persistence.save();
  }

  function consumeBudget(socket: WebSocket): boolean {
    const now = Date.now();
    const budget = messageBudgets.get(socket);
    if (budget === undefined || now - budget.windowStarted >= 60_000) {
      messageBudgets.set(socket, { windowStarted: now, count: 1 });
      return true;
    }
    budget.count += 1;
    return budget.count <= MAX_MESSAGES_PER_MINUTE;
  }

  function peerFor(socket: WebSocket): Peer {
    const peer = peers.get(socket);
    if (peer === undefined)
      throw new RoomError("NOT_IN_ROOM", "Сначала создайте комнату или войдите по коду.");
    return peer;
  }

  async function handleRequest(socket: WebSocket, text: string): Promise<void> {
    let requestId: string | undefined;
    let peer = peers.get(socket);
    try {
      if (!consumeBudget(socket)) {
        socket.close(4008, "Message limit exceeded");
        return;
      }
      let decoded: unknown;
      try {
        decoded = JSON.parse(text);
      } catch {
        throw new RoomError("BAD_MESSAGE", "Сообщение не является JSON.");
      }
      const parsed = multiplayerRequestSchema.safeParse(decoded);
      if (!parsed.success) throw new RoomError("BAD_MESSAGE", "Формат сетевого сообщения неверен.");
      const request = parsed.data;
      if (request.type === "ping") {
        send(socket, { type: "pong" });
        return;
      }
      if (
        request.type === "createRoom" ||
        request.type === "joinRoom" ||
        request.type === "resumeRoom"
      ) {
        if (peers.has(socket)) {
          throw new RoomError("ALREADY_IN_ROOM", "Сначала выйдите из текущей комнаты.");
        }
      }
      if (request.type === "createRoom") {
        attachPeer(socket, service.createRoom(request.name));
        return;
      }
      if (request.type === "joinRoom") {
        attachPeer(socket, service.joinRoom(request.code, request.name));
        return;
      }
      if (request.type === "resumeRoom") {
        attachPeer(socket, service.resumeRoom(request.code, request.token));
        return;
      }

      peer = peerFor(socket);
      if (request.type === "startGame") {
        const update = service.startGame(peer.code, peer.seat, connectedSeats(peer.code));
        persistence.save();
        broadcastRoom(peer.code);
        broadcastGame(peer.code, update);
        return;
      }
      if (request.type === "submitCommand") {
        requestId = request.requestId;
        const update = service.submitCommand(
          peer.code,
          peer.seat,
          request.command,
          request.requestId,
        );
        persistence.save();
        broadcastRoom(peer.code);
        broadcastGame(peer.code, update);
        return;
      }
      if (request.type === "battleReady") {
        const update = service.resolveGuardTurns(peer.code, peer.seat);
        if (update !== null) {
          persistence.save();
          broadcastRoom(peer.code);
          broadcastGame(peer.code, update);
        }
      }
    } catch (error) {
      const known = error instanceof RoomError ? error : null;
      const code = known?.code ?? "SERVER_ERROR";
      const message =
        known?.message ?? "Сервер не смог обработать действие. Попробуйте подключиться ещё раз.";
      sendError(socket, code, message, peer, requestId);
    }
  }

  httpServer.on("upgrade", (request, networkSocket, head) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const rawOrigin = request.headers.origin;
    const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
    if (url.pathname !== "/multiplayer") {
      networkSocket.destroy();
      return;
    }
    if (origin !== undefined && allowedOrigins.length > 0 && !allowedOrigins.includes(origin)) {
      networkSocket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      networkSocket.destroy();
      return;
    }
    webSockets.handleUpgrade(request, networkSocket, head, (socket) => {
      webSockets.emit("connection", socket, request);
    });
  });

  webSockets.on("connection", (socket) => {
    send(socket, { type: "hello" });
    socket.on("message", (data, isBinary) => {
      if (isBinary) {
        socket.close(1003, "Text messages only");
        return;
      }
      const text = Buffer.isBuffer(data)
        ? data.toString("utf8")
        : Array.isArray(data)
          ? Buffer.concat(data).toString("utf8")
          : Buffer.from(data).toString("utf8");
      void handleRequest(socket, text);
    });
    socket.on("close", () => {
      const peer = peers.get(socket);
      peers.delete(socket);
      if (peer === undefined) return;
      const key = roomKey(peer.code, peer.seat);
      if (connections.get(key) === socket) {
        connections.delete(key);
        broadcastRoom(peer.code);
      }
    });
    socket.on("error", (error) => {
      process.stderr.write(`WebSocket: ${error.message}\n`);
    });
  });

  return webSockets;
}
