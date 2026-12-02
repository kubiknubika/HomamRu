// Несколько противников на одном экране: 40-two-players.md, 43-opponent-screen.md.
import { applyCommand, createGame } from "@homamru/core";
import { CONTENT } from "@homamru/core/testkit";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Legend } from "../ui/Legend.tsx";
import { createSession } from "./session.ts";
import { playerColor } from "./stubs.ts";
import { computerToMove, endingOf } from "./view.ts";

function start() {
  const created = createGame(
    {
      id: "multiplayer-screen",
      name: "Проверка",
      terrain: Array.from({ length: 8 }, () => "........"),
      players: [
        { hero: { x: 0, y: 0, army: [{ creature: "militia", count: 5 }] } },
        { kind: "computer", hero: { x: 3, y: 3, army: [{ creature: "militia", count: 100 }] } },
        { kind: "computer", hero: { x: 4, y: 3, army: [{ creature: "militia", count: 1 }] } },
        { kind: "computer", hero: { x: 7, y: 7, army: [{ creature: "militia", count: 5 }] } },
      ],
      objects: [
        { type: "town", x: 0, y: 1, owner: 0, buildings: ["tavern"] },
        { type: "town", x: 2, y: 2, owner: 1, buildings: ["tavern"] },
        { type: "town", x: 5, y: 4, owner: 2, buildings: ["tavern"] },
        { type: "town", x: 7, y: 6, owner: 3, buildings: ["tavern"] },
      ],
      daysLimit: 2,
    },
    1,
    CONTENT,
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  return created.state;
}

describe("экран партии на четырёх", () => {
  it("цвета всех игроков различаются", () => {
    expect(new Set([0, 1, 2, 3].map(playerColor)).size).toBe(4);
  });

  it("обозначения связывают номера игроков с цветами карты", () => {
    const html = renderToStaticMarkup(createElement(Legend, { state: start(), onClose: () => {} }));
    for (let player = 0; player < 4; player += 1) {
      expect(html).toContain(`Игрок ${player + 1}`);
      expect(html).toContain(`#${playerColor(player).toString(16).padStart(6, "0")}`);
    }
    expect(html).toContain("вы");
    expect(html).toContain("компьютер");
  });

  it("бой двух компьютеров считается без экрана человека и остальные игроки продолжают", () => {
    const state = { ...start(), currentPlayer: 1 };
    const result = applyCommand(state, { type: "moveHero", player: 1, heroId: "B", path: ["E"] });
    if (!result.ok) throw new Error(result.message);
    expect(result.state.battle?.defenderHeroId).toBe("H2");
    const session = createSession(result.state);
    expect(session.getSnapshot().battle).toBeNull();
    session.opponentStep();
    const after = session.getSnapshot();
    expect(after.battle).toBeNull();
    expect(after.state.battle).toBeNull();
    expect(after.state.heroes.some((hero) => hero.owner === 2)).toBe(false);
    expect(after.state.outcome).toBeNull();
  });

  it("выбывший человек наблюдает: компьютеры играют до общего исхода", () => {
    const initial = start();
    const state = {
      ...initial,
      currentPlayer: 1,
      players: initial.players.map((player) =>
        player.id === 0 ? { ...player, eliminated: true } : player,
      ),
      heroes: initial.heroes.filter((hero) => hero.owner !== 0),
      objects: initial.objects.filter((object) => object.type !== "town" || object.owner !== 0),
    };
    const session = createSession(state);
    expect(endingOf(session.getSnapshot().state)).toBeNull();
    expect(computerToMove(session.getSnapshot().state)).toBe(true);
    session.skipOpponent();
    expect(session.getSnapshot().state.outcome).toBe("victory");
    expect(session.getSnapshot().state.winner).not.toBe(0);
    expect(endingOf(session.getSnapshot().state)).toEqual({
      kind: "defeat",
      reason: "nothing",
      winner: session.getSnapshot().state.winner,
    });
  });
});
