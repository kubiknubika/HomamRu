// Глобальные снимки разведки: docs/mechanics/73-map-spells.md.
import { describe, expect, it } from "vitest";
import { applyCommand } from "./commands.ts";
import { createGame } from "./game.ts";
import { GAME_SPELLS } from "./spellKit.ts";
import { CONTENT } from "./testkit.ts";
import {
  heroObservationsFor,
  objectObservationsFor,
  terrainKnownTo,
  updateMapKnowledge,
  UNKNOWN_TERRAIN,
} from "./vision.ts";
import type { GameState, MapObjectDefinition } from "./types.ts";

const WIDTH = 16;
const HEIGHT = 16;
const TERRAIN = Array.from({ length: HEIGHT }, () => ".".repeat(WIDTH));
const ARMY = [{ creature: "militia", count: 10 }];

type Start = { readonly x: number; readonly y: number; readonly kind?: "human" | "computer" };

function game(starts: readonly Start[], objects: readonly MapObjectDefinition[] = []): GameState {
  const created = createGame(
    {
      id: "vision-spells-test",
      name: "Обзорные заклинания",
      terrain: TERRAIN,
      players: starts.map((start, index) => ({
        kind: start.kind ?? (index === 0 ? "human" : "computer"),
        hero: { x: start.x, y: start.y, army: ARMY },
      })),
      objects,
    },
    1,
    CONTENT,
  );
  if (!created.ok) {
    throw new Error(created.errors.map((error) => error.message).join("; "));
  }
  return created.state;
}

const hiddenObjects: MapObjectDefinition[] = [
  { type: "pile", x: 12, y: 12, resource: "gold", amount: 8 },
  { type: "mine", x: 13, y: 12, kind: "sawmill" },
  { type: "town", x: 12, y: 14, owner: 1, buildings: ["tavern"] },
];

function spellGame(): GameState {
  const state = game(
    [
      { x: 2, y: 2 },
      { x: 14, y: 14 },
    ],
    hiddenObjects,
  );
  return updateMapKnowledge({
    ...state,
    spells: GAME_SPELLS,
    heroes: state.heroes.map((hero) =>
      hero.id === "A"
        ? { ...hero, book: true, spells: ["view-earth", "view-air"], mana: 30 }
        : hero,
    ),
  });
}

function cast(state: GameState, spell: "view-earth" | "view-air"): GameState {
  const result = applyCommand(state, { type: "castMap", player: 0, heroId: "A", spell });
  if (!result.ok) throw new Error(result.message);
  return result.state;
}

describe("глобальные заклинания разведки", () => {
  it("«Просмотр земли» запоминает шахты и ресурсы, но не города или героев", () => {
    const state = cast(spellGame(), "view-earth");
    const objects = objectObservationsFor(state, 0);
    expect(
      objects.filter(({ object }) => object.type === "mine" || object.type === "pile"),
    ).toHaveLength(2);
    expect(objects.every(({ current, seenDay }) => !current && seenDay === 1)).toBe(true);
    expect(objects.some(({ object }) => object.type === "town")).toBe(false);
    expect(heroObservationsFor(state, 0).some(({ hero }) => hero.owner === 1)).toBe(false);
    expect(terrainKnownTo(state, 0)[12]?.[12]).toBe(UNKNOWN_TERRAIN);
  });

  it("«Просмотр воздуха» запоминает города и чужих героев, но не шахты или ресурсы", () => {
    const state = cast(spellGame(), "view-air");
    const objects = objectObservationsFor(state, 0);
    expect(objects).toHaveLength(1);
    expect(objects[0]).toMatchObject({
      current: false,
      seenDay: 1,
      object: { type: "town", owner: 1 },
    });
    expect(heroObservationsFor(state, 0).find(({ hero }) => hero.owner === 1)).toMatchObject({
      current: false,
      seenDay: 1,
      hero: { id: "B", x: 14, y: 14 },
    });

    const nextDay = updateMapKnowledge({ ...state, day: 2 });
    expect(objectObservationsFor(nextDay, 0)[0]).toMatchObject({ current: false, seenDay: 1 });
    expect(heroObservationsFor(nextDay, 0).find(({ hero }) => hero.owner === 1)).toMatchObject({
      current: false,
      seenDay: 1,
    });
  });
});
