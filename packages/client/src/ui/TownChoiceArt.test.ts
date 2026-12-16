import { townOf } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mapIndexOf, startGame } from "../game/maps.ts";
import { createSession } from "../game/session.ts";
import { armyText } from "../game/townTexts.ts";
import { TownChoice, TownPortrait, TownTitle } from "./TownPortrait.tsx";
import { TownTavern } from "./TownTavern.tsx";

const factions = [
  "castle",
  "glade",
  "tower",
  "inferno",
  "dungeon",
  "necropolis",
  "stronghold",
  "fortress",
  "conflux",
];
afterEach(() => vi.unstubAllGlobals());
describe("рисунки в выборе городов и таверне", () => {
  it("все девять городов имеют точный безопасный ID; доступное имя — прежний текст", () => {
    vi.stubGlobal(
      "MAP_ASSETS",
      factions.map((id) => `towns/${id}.png`),
    );
    for (const faction of factions) {
      const html = renderToStaticMarkup(
        createElement(TownChoice, {
          faction,
          label: "Клетка (2, 4); герой здесь",
          onClick: () => {},
        }),
      );
      expect(html).toContain(`assets/towns/${faction}.png`);
      expect(html).toContain("Клетка (2, 4); герой здесь");
      expect(html).toContain('aria-hidden="true"');
      expect(html).toContain('alt=""');
    }
    vi.stubGlobal("MAP_ASSETS", ["towns/../castle.png"]);
    expect(
      renderToStaticMarkup(createElement(TownPortrait, { faction: "../castle" })),
    ).not.toContain("<img");
    expect(renderToStaticMarkup(createElement(TownPortrait, { faction: "glade" }))).toContain(
      ">Г</span>",
    );
  });
  it("шапка города использует только рисунок собственной фракции", () => {
    vi.stubGlobal("MAP_ASSETS", ["towns/glade.png"]);
    const html = renderToStaticMarkup(createElement(TownTitle, { faction: "glade" }));
    expect(html).toContain("assets/towns/glade.png");
    expect(html).toContain("Город</div>");
  });
  it("таверна сохраняет текст характеристик, армии и условия покупки", () => {
    const state = startGame(mapIndexOf("test-town")),
      town = townOf(state, 0),
      player = state.players[0];
    if (town === undefined || player === undefined) throw new Error("нет города или игрока");
    vi.stubGlobal(
      "MAP_ASSETS",
      player.tavern.flatMap((offer) => offer.army.map((stack) => `guards/${stack.creature}.png`)),
    );
    vi.stubGlobal("STAT_PICTURES", ["attack", "defense"]);
    const html = renderToStaticMarkup(
      createElement(TownTavern, { state, town, session: createSession(state) }),
    );
    for (const offer of player.tavern) {
      expect(html).toContain(`армия: ${armyText(state, offer.army)}`);
      for (const stack of offer.army) expect(html).toContain(`guards/${stack.creature}.png`);
    }
    expect(html.match(/src="[^"]*stat-attack.png"/g)).toHaveLength(2);
    expect(html.match(/src="[^"]*stat-defense.png"/g)).toHaveLength(2);
    expect(html).toContain("У вас уже есть герой");
    const empty = { ...state, heroes: [] };
    expect(
      renderToStaticMarkup(
        createElement(TownTavern, { state: empty, town, session: createSession(empty) }),
      ).match(/Нанять — 2500 золота/g),
    ).toHaveLength(2);
    vi.stubGlobal("MAP_ASSETS", []);
    vi.stubGlobal("STAT_PICTURES", []);
    const fallback = renderToStaticMarkup(
      createElement(TownTavern, { state, town, session: createSession(state) }),
    );
    expect(fallback).not.toContain("assets/guards/");
    expect(fallback).not.toContain("stat-attack.png");
    expect(fallback).toContain(`армия: ${armyText(state, player.tavern[0]?.army ?? [])}`);
  });
});
