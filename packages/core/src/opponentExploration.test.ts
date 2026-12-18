// Исследование продолжает видимый маршрут к известной границе, не шагая в туман.
import { describe, expect, it } from "vitest";
import { chooseMapCommand } from "./opponent.ts";
import { deltaOf } from "./map.ts";
import { duel } from "./duelKit.ts";
import { terrainVisibleTo, UNKNOWN_TERRAIN } from "./vision.ts";
import type { GameState } from "./types.ts";

const WIDTH = 16;
const HEIGHT = 16;

describe("исследование видимой границы", () => {
  it("идёт видимым отрезком к границе, даже если дальнейший известный путь скрыт стеной", () => {
    const terrain = Array.from({ length: HEIGHT }, (_row, y) => {
      const row = Array.from({ length: WIDTH }, () => ".");
      if (y >= 1 && y <= HEIGHT - 2) row[7] = "#";
      return row.join("");
    });
    const exploredTerrain = terrain.map((row, y) =>
      y === 5 ? `${row.slice(0, 10)}${UNKNOWN_TERRAIN}${row.slice(11)}` : row,
    );
    const initial = duel([]);
    const state: GameState = {
      ...initial,
      map: { ...initial.map, width: WIDTH, height: HEIGHT, terrain },
      heroes: initial.heroes.map((hero) =>
        hero.owner === 0 ? { ...hero, x: 5, y: 5 } : { ...hero, x: 15, y: 15 },
      ),
      players: initial.players.map((player) =>
        player.id === 0
          ? {
              ...player,
              mapKnowledge: {
                exploredTerrain,
                rememberedObjects: [],
                rememberedHeroes: [],
              },
            }
          : player,
      ),
    };
    const visible = terrainVisibleTo(state, 0);
    expect(visible[5]?.[9]).toBe(true);
    expect(visible[0]?.[6]).toBe(false);

    const command = chooseMapCommand(state);
    expect(command.type).toBe("moveHero");
    if (command.type !== "moveHero") return;

    let x = 5;
    let y = 5;
    for (const direction of command.path) {
      const delta = deltaOf(direction);
      if (delta === undefined) throw new Error(`Неизвестное направление: ${direction}`);
      x += delta.dx;
      y += delta.dy;
      expect(visible[y]?.[x]).toBe(true);
    }
    expect(command.path.length).toBeGreaterThan(0);
  });

  it("идёт к ранее разведанной границе вне зрения, но заканчивает ход перед туманом", () => {
    const terrain = Array.from({ length: HEIGHT }, () => ".".repeat(WIDTH));
    const exploredTerrain = terrain.map((row, y) =>
      y === 5 ? `${row.slice(0, 11)}${UNKNOWN_TERRAIN}${row.slice(12)}` : row,
    );
    const initial = duel([]);
    const state: GameState = {
      ...initial,
      map: { ...initial.map, width: WIDTH, height: HEIGHT, terrain },
      heroes: initial.heroes.map((hero) =>
        hero.owner === 0 ? { ...hero, x: 5, y: 5 } : { ...hero, x: 15, y: 15 },
      ),
      players: initial.players.map((player) =>
        player.id === 0
          ? {
              ...player,
              mapKnowledge: {
                exploredTerrain,
                rememberedObjects: [],
                rememberedHeroes: [],
              },
            }
          : player,
      ),
    };
    expect(terrainVisibleTo(state, 0)[5]?.[10]).toBe(false);

    const command = chooseMapCommand(state);
    expect(command).toEqual({
      type: "moveHero",
      player: 0,
      heroId: "A",
      path: ["E", "E", "E", "E"],
    });
    const hiddenVariant: GameState = {
      ...state,
      map: {
        ...state.map,
        terrain: state.map.terrain.map((row, y) =>
          y === 5 ? `${row.slice(0, 11)}#${row.slice(12)}` : row,
        ),
      },
      objects: [{ id: "hidden-pile", type: "pile", x: 11, y: 5, resource: "gold", amount: 100 }],
    };
    expect(chooseMapCommand(hiddenVariant)).toEqual(command);
  });
});
