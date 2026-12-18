import { describe, expect, it, vi } from "vitest";
import {
  BUG_TRACKER_LIMITS,
  fetchBugReport,
  parseTicketCode,
  readTicketRefs,
  removeTicketRef,
  storeTicketRef,
  submitBugReport,
  ticketCode,
  trackerConfig,
} from "./bugTracker.ts";
import type { BugReportDraft, BugReportRecord, KeyValueStorage } from "./bugTracker.ts";

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

const config = {
  url: "https://game.supabase.co",
  publishableKey: "sb_publishable_public-client-key",
};

const draft: BugReportDraft = {
  category: "bug",
  title: "Герой не двигается",
  description: "После выбора клетки герой остаётся на месте.",
  stepsToReproduce: "Выбрать героя и нажать на соседнюю клетку.",
  expectedBehavior: "Герой должен перейти на клетку.",
  actualBehavior: "Герой не меняет положение.",
  gameVersion: "test-build",
  platform: "web",
};

function fixedCrypto(): Crypto {
  return {
    getRandomValues: <T extends ArrayBufferView | null>(array: T): T => {
      if (array instanceof Uint8Array) array.fill(0x11);
      return array;
    },
  } as Crypto;
}

function fetchMock(
  response: Response,
  onRequest?: (url: string, init?: RequestInit) => void,
): typeof fetch {
  return async (input, init) => {
    onRequest?.(String(input), init);
    return response.clone();
  };
}

const record: BugReportRecord = {
  id: "11111111-1111-4111-9111-111111111111",
  created_at: "2026-11-27T12:00:00.000Z",
  updated_at: "2026-11-27T12:05:00.000Z",
  category: "bug",
  title: draft.title,
  description: draft.description,
  steps_to_reproduce: draft.stepsToReproduce,
  expected_behavior: draft.expectedBehavior,
  actual_behavior: draft.actualBehavior,
  game_version: draft.gameVersion,
  platform: draft.platform,
  status: "in_progress",
  admin_reply: "Проверяем воспроизведение.",
};

describe("in-game bug tracker client", () => {
  it("accepts only complete HTTPS runtime config and trims the project URL", () => {
    expect(trackerConfig(" https://game.supabase.co/ ", " sb_publishable_x ")).toEqual({
      url: "https://game.supabase.co",
      publishableKey: "sb_publishable_x",
    });
    expect(trackerConfig("http://remote.example", "key")).toBeNull();
    expect(trackerConfig("https://user:password@game.supabase.co", "key")).toBeNull();
    expect(trackerConfig("https://game.supabase.co?x=1", "key")).toBeNull();
    expect(trackerConfig("https://game.supabase.co", " ")).toBeNull();
  });

  it("sends only on explicit submit, uses a private per-ticket key, and remembers it locally", async () => {
    const storage = new MemoryStorage();
    let requestUrl = "";
    let requestInit: RequestInit | undefined;
    const result = await submitBugReport(draft, null, config, {
      crypto: fixedCrypto(),
      storage,
      fetcher: fetchMock(new Response(null, { status: 201 }), (url, init) => {
        requestUrl = url;
        requestInit = init;
      }),
    });

    expect(requestUrl).toBe("https://game.supabase.co/rest/v1/bug_reports");
    expect(requestInit?.method).toBe("POST");
    const headers = new Headers(requestInit?.headers);
    expect(headers.get("apikey")).toBe(config.publishableKey);
    expect(headers.get("x-client-info")).toBe(`homamru-bug-tracker:${result.ticket.key}`);
    expect(headers.has("authorization")).toBe(false);
    const payload = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
    expect(payload).toMatchObject({
      id: result.ticket.id,
      tracking_key: result.ticket.key,
      category: "bug",
      title: draft.title,
      description: draft.description,
      game_version: draft.gameVersion,
      platform: draft.platform,
      diagnostic_dump: null,
    });
    expect(payload).not.toHaveProperty("email");
    expect(payload).not.toHaveProperty("user_agent");
    expect(result.storedLocally).toBe(true);
    expect(readTicketRefs(storage)).toEqual([result.ticket]);
    expect(parseTicketCode(ticketCode(result.ticket))).toEqual(result.ticket);
  });

  it("includes a diagnostic dump only when explicitly passed and rejects oversized attachments", async () => {
    let body = "";
    const fetcher = fetchMock(new Response(null, { status: 201 }), (_url, init) => {
      body = String(init?.body);
    });
    await submitBugReport(draft, '{"kind":"homamru-dump"}', config, {
      crypto: fixedCrypto(),
      storage: null,
      fetcher,
    });
    expect(JSON.parse(body)).toMatchObject({ diagnostic_dump: '{"kind":"homamru-dump"}' });
    expect(BUG_TRACKER_LIMITS.maxDiagnosticDumpBytes).toBe(700_000);
    const noRequest = vi.fn<typeof fetch>();
    await expect(
      submitBugReport(draft, "x".repeat(700_001), config, {
        crypto: fixedCrypto(),
        fetcher: noRequest,
      }),
    ).rejects.toThrow("больше 700 КБ");
    expect(noRequest).not.toHaveBeenCalled();
  });

  it("keeps the report and recovery code accessible when local storage is blocked", async () => {
    const blocked: KeyValueStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    const result = await submitBugReport(draft, null, config, {
      crypto: fixedCrypto(),
      storage: blocked,
      fetcher: fetchMock(new Response(null, { status: 201 })),
    });
    expect(result.storedLocally).toBe(false);
    expect(result.ticket.key).toMatch(/^[0-9a-f]{64}$/);
    expect(ticketCode(result.ticket)).toContain(".");
  });

  it("validates imported codes and can hide a saved reference without deleting the server report", () => {
    expect(parseTicketCode("not a ticket")).toBeNull();
    expect(parseTicketCode(`${record.id}.wrong`)).toBeNull();
    const storage = new MemoryStorage();
    const ticket = { id: record.id, key: "1".repeat(64) };
    expect(storeTicketRef(ticket, storage)).toBe(true);
    expect(readTicketRefs(storage)).toEqual([ticket]);
    expect(removeTicketRef(ticket.id, storage)).toBe(true);
    expect(readTicketRefs(storage)).toEqual([]);
  });

  it("reads status and reply without asking Supabase for the dump or secret column", async () => {
    let requestUrl = "";
    let requestInit: RequestInit | undefined;
    const ticket = { id: record.id, key: "1".repeat(64) };
    const response = new Response(JSON.stringify([record]), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
    const found = await fetchBugReport(
      ticket,
      config,
      fetchMock(response, (url, init) => {
        requestUrl = url;
        requestInit = init;
      }),
    );
    const url = new URL(requestUrl);
    expect(url.pathname).toBe("/rest/v1/bug_reports");
    expect(url.searchParams.get("id")).toBe(`eq.${ticket.id}`);
    expect(url.searchParams.get("select")).not.toContain("diagnostic_dump");
    expect(url.searchParams.get("select")).not.toContain("tracking_key");
    expect(new Headers(requestInit?.headers).get("x-client-info")).toBe(
      `homamru-bug-tracker:${ticket.key}`,
    );
    expect(found).toEqual(record);
  });

  it("surfaces server-side failures without silently creating a local-only ticket", async () => {
    const storage = new MemoryStorage();
    await expect(
      submitBugReport(draft, null, config, {
        crypto: fixedCrypto(),
        storage,
        fetcher: fetchMock(
          new Response(JSON.stringify({ message: "row-level policy rejected the insert" }), {
            status: 403,
            headers: { "content-type": "application/json" },
          }),
        ),
      }),
    ).rejects.toThrow("row-level policy rejected the insert");
    expect(readTicketRefs(storage)).toEqual([]);
  });
});
