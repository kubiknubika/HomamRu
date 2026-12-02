// Прогноз угрозы городу учитывает, успел ли противник походить сегодня.
import { describe, expect, it } from "vitest";
import { army, duel, put } from "./duelKit.ts";
import { NO_RESOURCES } from "./objects.ts";
import { chooseMapCommand } from "./opponent.ts";
import type { GameState, MapObjectDefinition } from "./types.ts";

function withResources(state: GameState, gold: number, wood: number, ore: number): GameState {
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      resources: { ...NO_RESOURCES, gold, wood, ore },
    })),
  };
}

function heroGoes(state: GameState): string {
  const command = chooseMapCommand(state);
  return command.type === "moveHero"
    ? command.path.join(",")
    : command.type === "endTurn"
      ? "стоит"
      : command.type;
}

describe("учёт очереди хода при обороне", () => {
  it("враг уже ходил: не считает остаток движения доступным до завтра", () => {
    // Город игрока 1 в (1, 1), враг в (15, 1), ополченцы врага сильнее.
    // 1400 очков — два полных хода, а первый из них только завтра: три дня с сегодняшним.
    const home: MapObjectDefinition = {
      type: "town",
      x: 1,
      y: 1,
      owner: 1,
      buildings: ["tavern", "fort", "militia-yard"],
    };
    const pile: MapObjectDefinition = { type: "pile", x: 1, y: 2, resource: "gold", amount: 100 };
    const base = duel([home, pile], army("militia:200"), army("militia:100"));
    const larger = {
      ...base,
      currentPlayer: 1,
      map: {
        ...base.map,
        width: 18,
        height: 18,
        terrain: Array.from({ length: 18 }, () => ".".repeat(18)),
      },
    };
    const positioned = withResources(put(put(larger, "A", 15, 1), "B", 1, 1), 0, 0, 0);
    for (const remaining of [0, 400, 900]) {
      const state = {
        ...positioned,
        heroes: positioned.heroes.map((hero) =>
          hero.id === "A" ? { ...hero, movement: remaining } : hero,
        ),
      };
      expect(heroGoes(state)).toBe("S");
    }
  });

  it("враг уже ходил: удалённая угроза не заставляет героя преждевременно возвращаться", () => {
    const home: MapObjectDefinition = {
      type: "town",
      x: 1,
      y: 1,
      owner: 1,
      buildings: ["tavern", "fort", "militia-yard"],
    };
    const pile: MapObjectDefinition = { type: "pile", x: 2, y: 2, resource: "gold", amount: 100 };
    const base = duel([home, pile], army("militia:80"), army("militia:100"));
    const larger = {
      ...base,
      currentPlayer: 1,
      map: {
        ...base.map,
        width: 18,
        height: 18,
        terrain: Array.from({ length: 18 }, () => ".".repeat(18)),
      },
    };
    const positioned = withResources(put(put(larger, "A", 15, 1), "B", 2, 1), 0, 0, 0);
    const state = {
      ...positioned,
      heroes: positioned.heroes.map((hero) =>
        hero.id === "A" ? { ...hero, movement: 400 } : hero,
      ),
    };
    expect(heroGoes(state)).toBe("S");
  });

  it("враг уже ходил, но за следующий день дойдёт до города — герой остаётся", () => {
    const home: MapObjectDefinition = {
      type: "town",
      x: 1,
      y: 1,
      owner: 1,
      buildings: ["tavern", "fort", "militia-yard"],
    };
    const pile: MapObjectDefinition = { type: "pile", x: 1, y: 2, resource: "gold", amount: 100 };
    const base = duel([home, pile], army("militia:200"), army("militia:100"));
    const positioned = withResources(
      put(put({ ...base, currentPlayer: 1 }, "A", 5, 1), "B", 1, 1),
      0,
      0,
      0,
    );
    const state = {
      ...positioned,
      heroes: positioned.heroes.map((hero) => (hero.id === "A" ? { ...hero, movement: 0 } : hero)),
    };
    expect(heroGoes(state)).toBe("стоит");
  });
});
