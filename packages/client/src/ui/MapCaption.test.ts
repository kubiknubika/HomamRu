import { fullyRevealedMapKnowledge, RESOURCES } from "@homamru/core";
import type { GameState } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { describeCell, mapCaption } from "../game/captions.ts";
import { startGame } from "../game/maps.ts";
import { select } from "../game/view.ts";
import { captionPictures, MapCaption } from "./MapCaption.tsx";

function fullyKnownToHuman(source: GameState): GameState {
  return {
    ...source,
    players: source.players.map((player) =>
      player.id === 0
        ? { ...player, mapKnowledge: fullyRevealedMapKnowledge(source, player.id) }
        : player,
    ),
  };
}

const state = fullyKnownToHuman(startGame(0));
const find = <T extends "pile" | "guard" | "mine" | "town">(type: T) => {
  const object = state.objects.find((item) => item.type === type);
  if (object === undefined) throw new Error(`нет ${type}`);
  return object as Extract<typeof object, { type: T }>;
};
const pile = find("pile"),
  guard = find("guard"),
  mine = find("mine"),
  town = find("town");
const enemy = state.heroes.find((hero) => hero.owner !== 0);
if (enemy === undefined) throw new Error("нет противника");
const selection = select(state, pile);
if (selection === null) throw new Error("нет выбора");
afterEach(() => vi.unstubAllGlobals());

describe("рисунки подписей карты", () => {
  it("отбирает точные изображения для всех ресурсов и шахт", () => {
    for (const resource of RESOURCES) {
      const object = { ...pile, resource };
      const s = fullyKnownToHuman({ ...state, objects: [object] });
      expect(captionPictures(s, null, object)).toEqual([{ group: "piles", id: resource }]);
    }
    for (const kind of [
      "sawmill",
      "ore-pit",
      "gold-mine",
      "alchemist-lab",
      "sulfur-dune",
      "crystal-cavern",
      "gem-pond",
    ] as const) {
      const object = { ...mine, kind };
      expect(
        captionPictures(fullyKnownToHuman({ ...state, objects: [object] }), null, object),
      ).toEqual([{ group: "mines", id: kind }]);
    }
  });
  it("учитывает все виды объектов, совпадение с героем и не показывает своего героя", () => {
    for (const faction of [
      "castle",
      "glade",
      "tower",
      "inferno",
      "dungeon",
      "necropolis",
      "stronghold",
      "fortress",
      "conflux",
    ]) {
      const object = { ...town, faction };
      expect(
        captionPictures(fullyKnownToHuman({ ...state, objects: [object] }), null, object),
      ).toEqual([{ group: "towns", id: faction }]);
    }
    const s = fullyKnownToHuman({
      ...state,
      objects: [guard],
      heroes: [{ ...enemy, x: guard.x, y: guard.y }],
    });
    expect(captionPictures(s, null, guard)).toEqual([
      { group: "guards", id: guard.creature },
      { group: "heroes", id: enemy.kind },
    ]);
    expect(describeCell(s, guard)).toContain("Герой противника");
    const own = state.heroes.find((hero) => hero.owner === 0);
    if (own === undefined) throw new Error("нет своего героя");
    expect(
      captionPictures(fullyKnownToHuman({ ...state, objects: [], heroes: [own] }), null, own),
    ).toEqual([]);
  });
  it("сохраняет точный вид каждого существующего охранника и героя", () => {
    expect(state.creatures.length).toBeGreaterThan(100);
    for (const creature of state.creatures) {
      const object = { ...guard, creature: creature.id };
      expect(
        captionPictures(
          fullyKnownToHuman({ ...state, objects: [object], heroes: [] }),
          null,
          object,
        ),
      ).toEqual([{ group: "guards", id: creature.id }]);
    }
    expect(state.heroKinds.length).toBeGreaterThan(1);
    for (const kind of state.heroKinds) {
      const hero = { ...enemy, kind: kind.id };
      expect(
        captionPictures(fullyKnownToHuman({ ...state, objects: [], heroes: [hero] }), null, hero),
      ).toEqual([{ group: "heroes", id: kind.id }]);
    }
  });

  it("удержание важнее предупреждения, пустая клетка возвращает предупреждение об охраннике в зоне", () => {
    const warning = { ...selection, fight: { kind: "guard" as const, guard } };
    expect(captionPictures(state, warning, null)).toEqual([
      { group: "guards", id: guard.creature },
    ]);
    expect(captionPictures(state, warning, mine)).toEqual([{ group: "mines", id: mine.kind }]);
    expect(captionPictures(state, warning, { x: -1, y: -1 })).toEqual([
      { group: "guards", id: guard.creature },
    ]);
    expect(mapCaption(state, warning, mine)).toBe(describeCell(state, mine));
    expect(mapCaption(state, warning, null)).toContain("будет бой");
    for (const kind of ["town", "capture"] as const) {
      expect(captionPictures(state, { ...selection, fight: { kind, town } }, null)).toEqual([
        { group: "towns", id: town.faction },
      ]);
    }
    const occupied = { ...town, garrison: [{ creature: "militia", count: 5 }] };
    expect(
      captionPictures(
        state,
        { ...selection, fight: { kind: "hero", hero: enemy, town: occupied } },
        null,
      ),
    ).toEqual([
      { group: "heroes", id: enemy.kind },
      { group: "towns", id: town.faction },
    ]);
    expect(
      captionPictures(
        state,
        { ...selection, fight: { kind: "hero", hero: enemy, town: { ...occupied, garrison: [] } } },
        null,
      ),
    ).toEqual([{ group: "heroes", id: enemy.kind }]);
  });
  it("без файла или с безопасными ID сохраняет подпись и не запрашивает другого объекта", () => {
    vi.stubGlobal("MAP_ASSETS", []);
    const render = (s: GameState) =>
      renderToStaticMarkup(
        createElement(MapCaption, { state: s, selection: null, inspected: guard }),
      );
    expect(render(state)).toContain("Охранник:");
    expect(render(state)).not.toContain("<img");
    vi.stubGlobal("MAP_ASSETS", [`guards/${guard.creature}.png`]);
    const html = render(state);
    expect(html).toContain(`guards/${guard.creature}.png`);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('alt=""');
    const unsafe = { ...guard, creature: "../boar" };
    vi.stubGlobal("MAP_ASSETS", ["guards/../boar.png"]);
    expect(render(fullyKnownToHuman({ ...state, objects: [unsafe] }))).not.toContain("<img");
    expect(
      renderToStaticMarkup(createElement(MapCaption, { state, selection: null, inspected: null })),
    ).toBe("");
  });
});
