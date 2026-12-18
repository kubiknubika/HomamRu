/**
 * Anonymous in-game issue reporting. The publishable Supabase key is intentionally public;
 * Postgres RLS grants access to a single report only when its per-ticket key is presented.
 */
import { isTicketRef, MAX_LOCAL_TICKETS, storeTicketRef } from "./bugTrackerStorage.ts";
import type { BugTicketRef, KeyValueStorage } from "./bugTrackerStorage.ts";

export {
  parseTicketCode,
  readTicketRefs,
  removeTicketRef,
  storeTicketRef,
  ticketCode,
} from "./bugTrackerStorage.ts";
export type { BugTicketRef, KeyValueStorage } from "./bugTrackerStorage.ts";

export type BugReportCategory = "bug" | "suggestion" | "other";
type BugReportStatus = "new" | "triaged" | "in_progress" | "resolved" | "declined";

export interface BugTrackerConfig {
  readonly url: string;
  readonly publishableKey: string;
}

export interface BugReportDraft {
  readonly category: BugReportCategory;
  readonly title: string;
  readonly description: string;
  readonly stepsToReproduce: string;
  readonly expectedBehavior: string;
  readonly actualBehavior: string;
  readonly gameVersion: string;
  readonly platform: string;
}

export interface BugReportRecord {
  readonly id: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly category: BugReportCategory;
  readonly title: string;
  readonly description: string;
  readonly steps_to_reproduce: string | null;
  readonly expected_behavior: string | null;
  readonly actual_behavior: string | null;
  readonly game_version: string;
  readonly platform: string;
  readonly status: BugReportStatus;
  readonly admin_reply: string | null;
}

export interface BugTrackerDependencies {
  readonly fetcher?: typeof fetch;
  readonly storage?: KeyValueStorage | null;
  readonly crypto?: Crypto;
}

export interface SubmittedBugReport {
  readonly ticket: BugTicketRef;
  /** False means the copy key must be saved by the player to retain local access. */
  readonly storedLocally: boolean;
}

const MAX_DUMP_BYTES = 700_000;
const READ_COLUMNS = [
  "id",
  "created_at",
  "updated_at",
  "category",
  "title",
  "description",
  "steps_to_reproduce",
  "expected_behavior",
  "actual_behavior",
  "game_version",
  "platform",
  "status",
  "admin_reply",
].join(",");

function envText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Returns null unless the public endpoint and publishable key are both configured. */
export function trackerConfig(url: string, publishableKey: string): BugTrackerConfig | null {
  const key = publishableKey.trim();
  if (url.trim() === "" || key === "") return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") return null;
    if (
      parsed.username !== "" ||
      parsed.password !== "" ||
      parsed.search !== "" ||
      parsed.hash !== ""
    )
      return null;
    const base = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
    return { url: base, publishableKey: key };
  } catch {
    return null;
  }
}

/** Runtime config is built at Vite build time. The publishable key is not a server secret. */
export const BUG_TRACKER_CONFIG = trackerConfig(
  envText(import.meta.env.VITE_SUPABASE_URL),
  envText(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY),
);

function randomTicket(cryptoSource: Crypto): BugTicketRef {
  const bytes = cryptoSource.getRandomValues(new Uint8Array(48));
  const uuidBytes = bytes.slice(0, 16);
  // RFC 4122 version 4 UUID, using the same cryptographically secure byte source as the key.
  uuidBytes[6] = (uuidBytes[6] ?? 0) & 0x0f;
  uuidBytes[6] = (uuidBytes[6] ?? 0) | 0x40;
  uuidBytes[8] = (uuidBytes[8] ?? 0) & 0x3f;
  uuidBytes[8] = (uuidBytes[8] ?? 0) | 0x80;
  const hex = Array.from(uuidBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  const key = Array.from(bytes.subarray(16), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { id, key };
}

function validateDraft(draft: BugReportDraft): void {
  if (!(["bug", "suggestion", "other"] as const).includes(draft.category)) {
    throw new Error("Выберите категорию обращения.");
  }
  if (draft.title.trim().length < 5 || draft.title.trim().length > 120) {
    throw new Error("Заголовок должен содержать от 5 до 120 символов.");
  }
  if (draft.description.trim().length < 15 || draft.description.trim().length > 5000) {
    throw new Error("Описание должно содержать от 15 до 5000 символов.");
  }
  if (draft.stepsToReproduce.length > 5000) {
    throw new Error("Шаги воспроизведения слишком длинные.");
  }
  if (draft.expectedBehavior.length > 2000 || draft.actualBehavior.length > 2000) {
    throw new Error("Ожидаемое или фактическое поведение слишком длинные.");
  }
  if (draft.gameVersion.length > 80 || draft.platform.length > 32) {
    throw new Error("Сведения о версии игры некорректны.");
  }
}

function requestHeaders(config: BugTrackerConfig, ticketKey: string, json: boolean): Headers {
  const headers = new Headers({
    apikey: config.publishableKey,
    // x-client-info is on Supabase REST's CORS allow-list. The policy reads only this exact token.
    "x-client-info": `homamru-bug-tracker:${ticketKey}`,
  });
  if (json) {
    headers.set("content-type", "application/json");
    headers.set("prefer", "return=minimal");
  }
  return headers;
}

async function errorFrom(response: Response): Promise<Error> {
  let detail = "";
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "message" in body) {
      const message = (body as { message?: unknown }).message;
      if (typeof message === "string") detail = message.slice(0, 240);
    }
  } catch {
    // A non-JSON proxy response still gets a useful, non-sensitive HTTP status below.
  }
  return new Error(
    detail === "" ? `Сервер багтрекера ответил с ошибкой (${response.status}).` : detail,
  );
}

/** Sends a report only after the player presses Submit. No retry happens in the background. */
export async function submitBugReport(
  draft: BugReportDraft,
  diagnosticDump: string | null,
  config: BugTrackerConfig | null = BUG_TRACKER_CONFIG,
  dependencies: BugTrackerDependencies = {},
): Promise<SubmittedBugReport> {
  if (config === null) throw new Error("Багтрекер не настроен.");
  validateDraft(draft);
  if (
    diagnosticDump !== null &&
    new TextEncoder().encode(diagnosticDump).byteLength > MAX_DUMP_BYTES
  ) {
    throw new Error("Диагностический дамп больше 700 КБ. Не отправляйте его этим способом.");
  }
  const cryptoSource = dependencies.crypto ?? globalThis.crypto;
  if (cryptoSource === undefined || typeof cryptoSource.getRandomValues !== "function") {
    throw new Error("На устройстве недоступен защищённый генератор ключей для обращения.");
  }
  const ticket = randomTicket(cryptoSource);
  const payload = {
    id: ticket.id,
    tracking_key: ticket.key,
    category: draft.category,
    title: draft.title.trim(),
    description: draft.description.trim(),
    steps_to_reproduce: draft.stepsToReproduce.trim() || null,
    expected_behavior: draft.expectedBehavior.trim() || null,
    actual_behavior: draft.actualBehavior.trim() || null,
    game_version: draft.gameVersion,
    platform: draft.platform,
    diagnostic_dump: diagnosticDump,
  };
  const fetcher = dependencies.fetcher ?? fetch;
  let response: Response;
  try {
    response = await fetcher(`${config.url}/rest/v1/bug_reports`, {
      method: "POST",
      headers: requestHeaders(config, ticket.key, true),
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      "Не удалось связаться с багтрекером. Проверьте подключение к интернету и попробуйте ещё раз.",
    );
  }
  if (!response.ok) throw await errorFrom(response);
  const storage = dependencies.storage === undefined ? undefined : dependencies.storage;
  return { ticket, storedLocally: storeTicketRef(ticket, storage) };
}

function isBugReportRecord(value: unknown): value is BugReportRecord {
  if (typeof value !== "object" || value === null) return false;
  const report = value as Record<string, unknown>;
  return (
    typeof report.id === "string" &&
    typeof report.created_at === "string" &&
    typeof report.updated_at === "string" &&
    (report.category === "bug" ||
      report.category === "suggestion" ||
      report.category === "other") &&
    typeof report.title === "string" &&
    typeof report.description === "string" &&
    (report.steps_to_reproduce === null || typeof report.steps_to_reproduce === "string") &&
    (report.expected_behavior === null || typeof report.expected_behavior === "string") &&
    (report.actual_behavior === null || typeof report.actual_behavior === "string") &&
    typeof report.game_version === "string" &&
    typeof report.platform === "string" &&
    (report.status === "new" ||
      report.status === "triaged" ||
      report.status === "in_progress" ||
      report.status === "resolved" ||
      report.status === "declined") &&
    (report.admin_reply === null || typeof report.admin_reply === "string")
  );
}

/** Returns one ticket's status, never the raw diagnostic dump or its private access key. */
export async function fetchBugReport(
  ticket: BugTicketRef,
  config: BugTrackerConfig | null = BUG_TRACKER_CONFIG,
  fetcher: typeof fetch = fetch,
): Promise<BugReportRecord | null> {
  if (config === null) throw new Error("Багтрекер не настроен.");
  if (!isTicketRef(ticket)) throw new Error("Код обращения повреждён.");
  const query = new URLSearchParams({ id: `eq.${ticket.id}`, select: READ_COLUMNS, limit: "1" });
  let response: Response;
  try {
    response = await fetcher(`${config.url}/rest/v1/bug_reports?${query.toString()}`, {
      method: "GET",
      headers: requestHeaders(config, ticket.key, false),
    });
  } catch {
    throw new Error(
      "Не удалось обновить обращения. Проверьте подключение к интернету и попробуйте ещё раз.",
    );
  }
  if (!response.ok) throw await errorFrom(response);
  let rows: unknown;
  try {
    rows = await response.json();
  } catch {
    throw new Error("Багтрекер вернул нечитаемый ответ.");
  }
  if (!Array.isArray(rows)) throw new Error("Багтрекер вернул ответ неверного формата.");
  const report = rows[0];
  return isBugReportRecord(report) ? report : null;
}

export const BUG_TRACKER_LIMITS = {
  maxDiagnosticDumpBytes: MAX_DUMP_BYTES,
  maxLocalTickets: MAX_LOCAL_TICKETS,
} as const;
