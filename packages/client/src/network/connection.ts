import type { Command } from "@homamru/core";
import type {
  MultiplayerRequest,
  MultiplayerRoomView,
  MultiplayerServerMessage,
  MultiplayerGameSync,
} from "@homamru/data";
import {
  clearSavedCredentials,
  createRequestId,
  isServerMessage,
  normalizeMultiplayerUrl,
  readCredentials,
  rememberedRoomCode,
  saveCredentials,
  saveMultiplayerUrl,
  savedMultiplayerUrl,
} from "./connectionProtocol.ts";
import type { SavedCredentials } from "./connectionProtocol.ts";

export { normalizeMultiplayerUrl, rememberedRoomCode, savedMultiplayerUrl };

function roomWithSeatDisconnected(
  room: MultiplayerRoomView | null,
  seat: 0 | 1 | null,
): MultiplayerRoomView | null {
  if (room === null || seat === null) return room;
  return {
    ...room,
    seats: [
      { ...room.seats[0], connected: seat === 0 ? false : room.seats[0].connected },
      { ...room.seats[1], connected: seat === 1 ? false : room.seats[1].connected },
    ],
  };
}

type ConnectionStatus = "idle" | "connecting" | "connected" | "reconnecting" | "closed";

export interface MultiplayerSnapshot {
  readonly status: ConnectionStatus;
  readonly room: MultiplayerRoomView | null;
  readonly seat: 0 | 1 | null;
  readonly game: MultiplayerGameSync | null;
  readonly error: string | null;
  readonly failedRequestId: string | null;
}

export type MultiplayerListener = () => void;
export type MultiplayerGameListener = (
  game: MultiplayerGameSync | null,
  rejectedRequestId?: string,
) => void;

const RECONNECT_START_MS = 700;
const RECONNECT_MAX_MS = 12_000;

export class MultiplayerConnection {
  private socket: WebSocket | null = null;
  private url: string | null = null;
  private credentials: SavedCredentials | null = null;
  private pendingInitial: MultiplayerRequest | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private reconnectDelay = RECONNECT_START_MS;
  private manualClose = false;
  private readonly listeners = new Set<MultiplayerListener>();
  private readonly gameListeners = new Set<MultiplayerGameListener>();
  private snapshot: MultiplayerSnapshot = {
    status: "idle",
    room: null,
    seat: null,
    game: null,
    error: null,
    failedRequestId: null,
  };

  getSnapshot = (): MultiplayerSnapshot => this.snapshot;

  subscribe = (listener: MultiplayerListener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  subscribeGame = (listener: MultiplayerGameListener): (() => void) => {
    this.gameListeners.add(listener);
    return () => this.gameListeners.delete(listener);
  };

  createRoom(serverUrl: string, name: string): void {
    this.begin(serverUrl, { type: "createRoom", name });
  }

  joinRoom(serverUrl: string, code: string, name: string): void {
    this.begin(serverUrl, { type: "joinRoom", code: code.trim().toUpperCase(), name });
  }

  resumeRoom(serverUrl: string): void {
    const credentials = readCredentials();
    if (credentials === null) {
      this.update({ error: "На этом устройстве нет сохранённого места в сетевой комнате." });
      return;
    }
    this.credentials = credentials;
    this.begin(serverUrl, { type: "resumeRoom", ...credentials });
  }

  startGame(): void {
    this.write({ type: "startGame" });
  }

  submitCommand(command: Command): string | null {
    if (this.socket?.readyState !== WebSocket.OPEN || this.snapshot.status !== "connected") {
      return null;
    }
    const requestId = createRequestId();
    if (requestId === null) {
      this.update({ error: "Браузер не смог создать идентификатор сетевой команды." });
      return null;
    }
    if (!this.write({ type: "submitCommand", requestId, command })) return null;
    this.update({ error: null, failedRequestId: null });
    return requestId;
  }

  battleReady(): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN || this.snapshot.status !== "connected") {
      return false;
    }
    return this.write({ type: "battleReady" });
  }

  clearError(): void {
    this.update({ error: null, failedRequestId: null });
  }

  forgetRoom(): void {
    this.credentials = null;
    clearSavedCredentials();
    this.disconnect();
    this.update({
      room: null,
      seat: null,
      game: null,
      error: null,
      failedRequestId: null,
      status: "closed",
    });
  }

  disconnect(): void {
    this.manualClose = true;
    if (this.reconnectTimer !== undefined) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const socket = this.socket;
    this.socket = null;
    socket?.close(1000, "Leaving multiplayer screen");
    this.update({
      status: "closed",
      room: roomWithSeatDisconnected(this.snapshot.room, this.snapshot.seat),
    });
  }

  private begin(serverUrl: string, request: MultiplayerRequest): void {
    let url: string;
    try {
      url = normalizeMultiplayerUrl(serverUrl);
    } catch (error) {
      this.update({ error: error instanceof Error ? error.message : "Адрес сервера неверен." });
      return;
    }
    saveMultiplayerUrl(url);
    this.manualClose = true;
    if (this.reconnectTimer !== undefined) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    this.socket?.close(1000, "Changing room");
    this.socket = null;
    this.manualClose = false;
    this.url = url;
    this.credentials = request.type === "resumeRoom" ? this.credentials : null;
    this.pendingInitial = request;
    this.reconnectDelay = RECONNECT_START_MS;
    this.update({
      status: "connecting",
      room: null,
      seat: null,
      game: null,
      error: null,
      failedRequestId: null,
    });
    this.openSocket();
  }

  private openSocket(): void {
    const url = this.url;
    if (url === null || this.manualClose) return;
    this.update({ status: this.credentials === null ? "connecting" : "reconnecting" });
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.addEventListener("open", () => {
      if (this.socket !== socket) return;
      this.reconnectDelay = RECONNECT_START_MS;
      this.update({ status: "connected" });
      if (this.credentials !== null) {
        this.write({ type: "resumeRoom", ...this.credentials });
      } else if (this.pendingInitial !== null) {
        const request = this.pendingInitial;
        this.pendingInitial = null;
        this.write(request);
      }
    });
    socket.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (this.socket !== socket) return;
      void this.receive(event.data);
    });
    socket.addEventListener("error", () => {
      if (this.socket === socket)
        this.update({ error: "Не удалось связаться с сетевым сервером." });
    });
    socket.addEventListener("close", () => {
      if (this.socket !== socket) return;
      this.socket = null;
      if (this.manualClose) return;
      const room = roomWithSeatDisconnected(this.snapshot.room, this.snapshot.seat);
      if (this.credentials === null) {
        this.update({ status: "closed", room });
        return;
      }
      this.update({ status: "reconnecting", room });
      this.scheduleReconnect();
    });
  }

  private scheduleReconnect(): void {
    if (this.manualClose || this.url === null || this.reconnectTimer !== undefined) return;
    const wait = this.reconnectDelay;
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, RECONNECT_MAX_MS);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.openSocket();
    }, wait);
  }

  private async receive(data: unknown): Promise<void> {
    try {
      const text =
        typeof data === "string" ? data : data instanceof Blob ? await data.text() : String(data);
      const parsed: unknown = JSON.parse(text);
      if (!isServerMessage(parsed)) return;
      this.handleMessage(parsed);
    } catch {
      this.update({ error: "Сервер прислал сообщение, которое не удалось прочитать." });
    }
  }

  private handleMessage(message: MultiplayerServerMessage): void {
    switch (message.type) {
      case "hello":
      case "pong":
        return;
      case "room": {
        this.update({
          room: message.room,
          seat: message.seat,
          error: null,
          failedRequestId: null,
          status: "connected",
        });
        if (message.token !== undefined) {
          this.credentials = { code: message.room.code, token: message.token };
          saveCredentials(this.credentials);
        }
        return;
      }
      case "game":
        this.update({ game: message.game, error: null, failedRequestId: null });
        this.publishGame(message.game);
        return;
      case "error":
        this.update({
          error: message.message,
          failedRequestId: message.requestId ?? null,
          ...(message.game === undefined ? {} : { game: message.game }),
        });
        if (message.game !== undefined || message.requestId !== undefined) {
          this.publishGame(message.game ?? null, message.requestId);
        }
        return;
    }
  }

  private write(request: MultiplayerRequest): boolean {
    const socket = this.socket;
    if (socket === null || socket.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(request));
    return true;
  }

  private publishGame(game: MultiplayerGameSync | null, rejectedRequestId?: string): void {
    for (const listener of this.gameListeners) listener(game, rejectedRequestId);
  }

  private update(changes: Partial<MultiplayerSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...changes };
    for (const listener of this.listeners) listener();
  }
}
