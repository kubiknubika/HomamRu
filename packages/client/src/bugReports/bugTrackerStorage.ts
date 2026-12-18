/** Device-local recovery references for reports in the shared Supabase tracker. */
export interface BugTicketRef {
  readonly id: string;
  readonly key: string;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const MAX_LOCAL_TICKETS = 50;
const TICKETS_STORAGE_KEY = "homamru-bug-tracker-tickets-v1";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KEY_PATTERN = /^[0-9a-f]{64}$/;

function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function isTicketRef(value: unknown): value is BugTicketRef {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    UUID_PATTERN.test(record.id) &&
    typeof record.key === "string" &&
    KEY_PATTERN.test(record.key)
  );
}

export function readTicketRefs(storage: KeyValueStorage | null = browserStorage()): BugTicketRef[] {
  if (storage === null) return [];
  try {
    const raw: unknown = JSON.parse(storage.getItem(TICKETS_STORAGE_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const unique = new Map<string, BugTicketRef>();
    for (const item of raw) {
      if (isTicketRef(item)) unique.set(item.id, { id: item.id.toLowerCase(), key: item.key });
    }
    return [...unique.values()].slice(0, MAX_LOCAL_TICKETS);
  } catch {
    return [];
  }
}

/** Keeps the recovery key on this device; it is not sent to analytics or written to the dump. */
export function storeTicketRef(
  ticket: BugTicketRef,
  storage: KeyValueStorage | null = browserStorage(),
): boolean {
  if (storage === null || !isTicketRef(ticket)) return false;
  try {
    const refs = readTicketRefs(storage).filter((saved) => saved.id !== ticket.id.toLowerCase());
    if (refs.length >= MAX_LOCAL_TICKETS) return false;
    storage.setItem(
      TICKETS_STORAGE_KEY,
      JSON.stringify([{ id: ticket.id.toLowerCase(), key: ticket.key }, ...refs]),
    );
    return true;
  } catch {
    return false;
  }
}

export function removeTicketRef(
  id: string,
  storage: KeyValueStorage | null = browserStorage(),
): boolean {
  if (storage === null) return false;
  try {
    const refs = readTicketRefs(storage).filter((ticket) => ticket.id !== id.toLowerCase());
    storage.setItem(TICKETS_STORAGE_KEY, JSON.stringify(refs));
    return true;
  } catch {
    return false;
  }
}

export function ticketCode(ticket: BugTicketRef): string {
  return `${ticket.id}.${ticket.key}`;
}

export function parseTicketCode(value: string): BugTicketRef | null {
  const match = /^([0-9a-f-]{36})\.([0-9a-f]{64})$/i.exec(value.trim());
  if (match === null) return null;
  const ticket = { id: match[1]?.toLowerCase() ?? "", key: match[2]?.toLowerCase() ?? "" };
  return isTicketRef(ticket) ? ticket : null;
}
