import type { MultiplayerRoomView } from "@homamru/data";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MultiplayerConnection } from "../network/connection.ts";
import type { MultiplayerSnapshot } from "../network/connection.ts";
import { MultiplayerLobby, MultiplayerStatus } from "./MultiplayerLobby.tsx";

function snapshot(overrides: Partial<MultiplayerSnapshot> = {}): MultiplayerSnapshot {
  return {
    status: "idle",
    room: null,
    seat: null,
    game: null,
    error: null,
    failedRequestId: null,
    ...overrides,
  };
}

const waitingRoom: MultiplayerRoomView = {
  code: "ABCD23",
  status: "waiting",
  revision: 0,
  seats: [
    { seat: 0, name: "Алиса", connected: true },
    { seat: 1, name: null, connected: false },
  ],
};

describe("окно сетевой комнаты", () => {
  it("предлагает подключиться, войти по коду или создать приватную комнату", () => {
    const html = renderToStaticMarkup(
      createElement(MultiplayerLobby, {
        connection: new MultiplayerConnection(),
        snapshot: snapshot(),
        onClose: () => {},
      }),
    );
    expect(html).toContain('aria-label="Сетевая игра"');
    expect(html).toContain("Ваше имя");
    expect(html).toContain("Адрес сервера");
    expect(html).toContain("Код комнаты");
    expect(html).toContain("Войти по коду");
    expect(html).toContain("Создать комнату");
  });

  it("показывает приглашение, места игроков и ждёт второго подключения", () => {
    const html = renderToStaticMarkup(
      createElement(MultiplayerLobby, {
        connection: new MultiplayerConnection(),
        snapshot: snapshot({
          status: "connected",
          room: waitingRoom,
          seat: 0,
        }),
        onClose: () => {},
      }),
    );
    expect(html).toContain("ABCD23");
    expect(html).toContain("Алиса");
    expect(html).toContain("Ожидание игрока");
    expect(html).toContain("Копировать код");
    expect(html).toContain("Начать партию");
    expect(html).toContain("disabled");
  });

  it("объясняет, что отключившегося соперника ждут без автоматической передачи хода", () => {
    const playing: MultiplayerRoomView = {
      ...waitingRoom,
      status: "playing",
      seats: [
        { seat: 0, name: "Алиса", connected: true },
        { seat: 1, name: "Борис", connected: false },
      ],
    };
    const html = renderToStaticMarkup(
      createElement(MultiplayerStatus, {
        snapshot: snapshot({ status: "connected", room: playing, seat: 0 }),
        session: null,
      }),
    );
    expect(html).toContain("Соперник отключился");
    expect(html).toContain("не передаётся автоматически");
  });
});
