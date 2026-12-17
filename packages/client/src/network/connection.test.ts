import type { MultiplayerGameSync } from "@homamru/data";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MultiplayerConnection,
  normalizeMultiplayerUrl,
  rememberedRoomCode,
} from "./connection.ts";

class MockSocket {
  static readonly OPEN = 1;
  static readonly instances: MockSocket[] = [];
  readonly url: string;
  readonly sent: string[] = [];
  readyState = 0;
  private readonly listeners = new Map<string, Set<EventListener>>();

  constructor(url: string) {
    this.url = url;
    MockSocket.instances.push(this);
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    const handlers = this.listeners.get(type) ?? new Set<EventListener>();
    handlers.add(
      typeof listener === "function" ? listener : (event) => listener.handleEvent(event),
    );
    this.listeners.set(type, handlers);
  }

  open(): void {
    this.readyState = MockSocket.OPEN;
    this.emit("open", new Event("open"));
  }

  receive(message: unknown): void {
    this.emit("message", new MessageEvent("message", { data: JSON.stringify(message) }));
  }

  close(): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.emit("close", new Event("close"));
  }

  private emit(type: string, event: Event): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  send(text: string): void {
    if (this.readyState !== MockSocket.OPEN) throw new Error("socket is not open");
    this.sent.push(text);
  }
}

const storageValues = new Map<string, string>();
const storage = {
  getItem(key: string): string | null {
    return storageValues.get(key) ?? null;
  },
  setItem(key: string, value: string): void {
    storageValues.set(key, value);
  },
  removeItem(key: string): void {
    storageValues.delete(key);
  },
};

function sampleGame(revision: number): MultiplayerGameSync {
  return {
    revision,
    state: {},
    events: [],
    battleState: null,
    opening: [],
    battleParticipants: [],
    battleActive: false,
  } as unknown as MultiplayerGameSync;
}

function roomMessage(token = "t".repeat(32)) {
  return {
    type: "room",
    seat: 0,
    token,
    room: {
      code: "ABCD23",
      status: "waiting",
      revision: 0,
      seats: [
        { seat: 0, name: "Алиса", connected: true },
        { seat: 1, name: null, connected: false },
      ],
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  storageValues.clear();
  MockSocket.instances.length = 0;
});

describe("адрес сетевой игры", () => {
  it("нормализует HTTP(S) и WebSocket-адреса к endpoint комнаты", () => {
    expect(normalizeMultiplayerUrl("example.test:8787")).toBe("ws://example.test:8787/multiplayer");
    expect(normalizeMultiplayerUrl("https://example.test")).toBe("wss://example.test/multiplayer");
    expect(normalizeMultiplayerUrl("wss://example.test/multiplayer")).toBe(
      "wss://example.test/multiplayer",
    );
  });

  it("отклоняет адрес с учётными данными или неподдерживаемой схемой", () => {
    expect(() => normalizeMultiplayerUrl("ftp://example.test")).toThrow("ws:// или wss://");
    expect(() => normalizeMultiplayerUrl("https://alice:secret@example.test")).toThrow(
      "Логин и пароль",
    );
  });
});

describe("сетевое соединение", () => {
  it("создаёт комнату, сохраняет место и доставляет обновления вместе с отказом команды", () => {
    vi.stubGlobal("WebSocket", MockSocket);
    vi.stubGlobal("localStorage", storage);
    const connection = new MultiplayerConnection();
    const deliveries: { readonly game: MultiplayerGameSync | null; readonly rejected?: string }[] =
      [];
    connection.subscribeGame((game, rejected) => {
      deliveries.push({ game, ...(rejected === undefined ? {} : { rejected }) });
    });

    connection.createRoom("http://example.test:8787", "Алиса");
    const socket = MockSocket.instances[0];
    expect(socket?.url).toBe("ws://example.test:8787/multiplayer");
    socket?.open();
    expect(JSON.parse(socket?.sent[0] ?? "null")).toEqual({ type: "createRoom", name: "Алиса" });
    socket?.receive(roomMessage());
    expect(rememberedRoomCode()).toBe("ABCD23");

    const requestId = connection.submitCommand({ type: "endTurn", player: 0 });
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/u);
    expect(JSON.parse(socket?.sent[1] ?? "null")).toMatchObject({
      type: "submitCommand",
      requestId,
      command: { type: "endTurn", player: 0 },
    });

    const game = sampleGame(0);
    socket?.receive({
      type: "error",
      code: "NOT_YOUR_TURN",
      message: "Сейчас ход соперника.",
      requestId,
      game,
    });
    expect(connection.getSnapshot()).toMatchObject({ failedRequestId: requestId, game });
    expect(deliveries.at(-1)).toEqual({ game, rejected: requestId });
    connection.disconnect();
  });

  it("переподключается по сохранённому токену без потери комнаты", () => {
    vi.stubGlobal("WebSocket", MockSocket);
    vi.stubGlobal("localStorage", storage);
    const connection = new MultiplayerConnection();
    connection.createRoom("example.test:8787", "Алиса");
    const initial = MockSocket.instances[0];
    initial?.open();
    initial?.receive(roomMessage());
    connection.disconnect();
    expect(connection.getSnapshot()).toMatchObject({
      status: "closed",
      room: { code: "ABCD23", seats: [{ connected: false }, { connected: false }] },
    });

    connection.resumeRoom("example.test:8787");
    const resumed = MockSocket.instances[1];
    resumed?.open();
    expect(JSON.parse(resumed?.sent[0] ?? "null")).toMatchObject({
      type: "resumeRoom",
      code: "ABCD23",
      token: "t".repeat(32),
    });
    connection.disconnect();
  });

  it("при неожиданном разрыве оставляет место отключённым и планирует переподключение", () => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", MockSocket);
    vi.stubGlobal("localStorage", storage);
    const connection = new MultiplayerConnection();
    connection.createRoom("example.test:8787", "Алиса");
    const socket = MockSocket.instances[0];
    socket?.open();
    socket?.receive(roomMessage());
    socket?.close();

    expect(connection.getSnapshot()).toMatchObject({
      status: "reconnecting",
      room: { code: "ABCD23", seats: [{ connected: false }, { connected: false }] },
    });
    connection.disconnect();
  });

  it("не блокирует соединение, если браузер запретил сохранение настроек", () => {
    vi.stubGlobal("WebSocket", MockSocket);
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw new Error("storage disabled");
      },
      removeItem: () => {},
    });
    const connection = new MultiplayerConnection();
    connection.createRoom("example.test:8787", "Алиса");
    expect(MockSocket.instances).toHaveLength(1);
    expect(connection.getSnapshot().error).toBeNull();
    connection.disconnect();
  });
});
