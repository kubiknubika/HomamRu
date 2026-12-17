import type { MultiplayerGameSync, MultiplayerServerMessage } from "@homamru/data";

export interface SavedCredentials {
  readonly code: string;
  readonly token: string;
}

const CREDENTIALS_KEY = "homamru.multiplayer.credentials";
const SERVER_URL_KEY = "homamru.multiplayer.server";

export function readCredentials(): SavedCredentials | null {
  try {
    const text = localStorage.getItem(CREDENTIALS_KEY);
    if (text === null) return null;
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null) return null;
    const value = parsed as Record<string, unknown>;
    return typeof value.code === "string" && typeof value.token === "string"
      ? { code: value.code, token: value.token }
      : null;
  } catch {
    return null;
  }
}

export function saveCredentials(credentials: SavedCredentials): void {
  try {
    localStorage.setItem(CREDENTIALS_KEY, JSON.stringify(credentials));
  } catch {
    // В закрытом/временном хранилище игра всё равно остаётся подключённой до закрытия вкладки.
  }
}

export function clearSavedCredentials(): void {
  try {
    localStorage.removeItem(CREDENTIALS_KEY);
  } catch {
    // Сетевое соединение не зависит от доступности localStorage.
  }
}

export function saveMultiplayerUrl(url: string): void {
  try {
    localStorage.setItem(SERVER_URL_KEY, url);
  } catch {
    // Недоступность настроек не должна блокировать подключение к комнате.
  }
}

export function rememberedRoomCode(): string | null {
  return readCredentials()?.code ?? null;
}

function defaultMultiplayerUrl(): string {
  const configured = import.meta.env.VITE_MULTIPLAYER_URL?.trim();
  if (configured) return normalizeMultiplayerUrl(configured);
  if (typeof window === "undefined") return "ws://localhost:8787/multiplayer";
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/multiplayer`;
}

export function savedMultiplayerUrl(): string {
  try {
    return localStorage.getItem(SERVER_URL_KEY) ?? defaultMultiplayerUrl();
  } catch {
    return defaultMultiplayerUrl();
  }
}

export function normalizeMultiplayerUrl(value: string): string {
  const input = value.trim();
  if (input.length === 0) throw new Error("Введите адрес сетевого сервера.");
  const withScheme = /^[a-z]+:\/\//iu.test(input) ? input : `http://${input}`;
  const url = new URL(withScheme);
  if (url.protocol === "http:") url.protocol = "ws:";
  if (url.protocol === "https:") url.protocol = "wss:";
  if (url.protocol !== "ws:" && url.protocol !== "wss:") {
    throw new Error("Адрес должен начинаться с ws:// или wss://.");
  }
  if (url.username !== "" || url.password !== "") {
    throw new Error("Логин и пароль в адресе не поддерживаются.");
  }
  if (url.pathname === "/") {
    url.pathname = "/multiplayer";
  } else if (!url.pathname.endsWith("/multiplayer")) {
    url.pathname = `${url.pathname.replace(/\/$/u, "")}/multiplayer`;
  }
  return url.toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGameSync(value: unknown): value is MultiplayerGameSync {
  if (!isRecord(value)) return false;
  const participants = value.battleParticipants;
  return (
    typeof value.revision === "number" &&
    Number.isInteger(value.revision) &&
    value.revision >= 0 &&
    isRecord(value.state) &&
    Array.isArray(value.events) &&
    Array.isArray(value.opening) &&
    Array.isArray(participants) &&
    participants.every((seat) => seat === 0 || seat === 1) &&
    typeof value.battleActive === "boolean" &&
    (value.battleState === null || isRecord(value.battleState)) &&
    (value.requestId === undefined || typeof value.requestId === "string")
  );
}

function isRoomView(value: unknown): boolean {
  if (!isRecord(value) || !Array.isArray(value.seats) || value.seats.length !== 2) return false;
  return (
    typeof value.code === "string" &&
    (value.status === "waiting" || value.status === "playing") &&
    typeof value.revision === "number" &&
    Number.isInteger(value.revision) &&
    value.revision >= 0 &&
    value.seats.every(
      (seat, index) =>
        isRecord(seat) &&
        seat.seat === index &&
        (seat.name === null || typeof seat.name === "string") &&
        typeof seat.connected === "boolean",
    )
  );
}

export function createRequestId(): string | null {
  try {
    const api = globalThis.crypto;
    if (typeof api.randomUUID === "function") return api.randomUUID();
    const bytes = api.getRandomValues(new Uint8Array(16));
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } catch {
    return null;
  }
}

export function isServerMessage(value: unknown): value is MultiplayerServerMessage {
  if (!isRecord(value) || typeof value.type !== "string") return false;
  switch (value.type) {
    case "hello":
    case "pong":
      return true;
    case "room":
      return (
        isRoomView(value.room) &&
        (value.seat === 0 || value.seat === 1) &&
        (value.token === undefined || typeof value.token === "string")
      );
    case "game":
      return isGameSync(value.game);
    case "error":
      return (
        typeof value.code === "string" &&
        typeof value.message === "string" &&
        (value.requestId === undefined || typeof value.requestId === "string") &&
        (value.game === undefined || isGameSync(value.game))
      );
    default:
      return false;
  }
}
