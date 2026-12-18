// Геометрия, симметрия и стоимость двух маршрутов проверяются отдельно от исходов ИИ.
import { createGame, findPath, playComputerGame } from "@homamru/core";
import type { GameState } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const WIDTH = 31;
const HEIGHT = 25;

function withOnlyPass(state: GameState, openY: 6 | 18): GameState {
  const terrain = state.map.terrain.map((row, y) => {
    if (y !== 6 && y !== 18) return row;
    if (y === openY) return row;
    return `${row.slice(0, 15)}#${row.slice(16)}`;
  });
  return {
    ...state,
    map: { ...state.map, terrain },
    objects: state.objects.filter((object) => object.type !== "guard"),
  };
}

describe("Две дороги", () => {
  it("два старта и оба маршрута зеркальны относительно центральной гряды", () => {
    const map = loadRivalsMap("two-routes");
    expect(map.terrain).toHaveLength(HEIGHT);
    expect(map.terrain.every((row) => row.length === WIDTH)).toBe(true);
    expect(map.players).toHaveLength(2);
    expect(map.daysLimit).toBe(120);
    expect(map.players.map((player) => player.kind ?? "human")).toEqual(["human", "computer"]);

    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        expect(map.terrain[y]?.[x]).toBe(map.terrain[y]?.[WIDTH - 1 - x]);
      }
      expect(map.terrain[y]?.[15]).toBe(y === 6 ? "=" : y === 18 ? "~" : "#");
    }
    expect(map.terrain[6]).toBe("=".repeat(WIDTH));
    expect(map.terrain[18]).toBe("~".repeat(WIDTH));

    const first = map.players[0];
    const second = map.players[1];
    if (first === undefined || second === undefined) throw new Error("Нет обоих стартов");
    expect(first.resources).toEqual(second.resources);
    expect(second.hero).toEqual({ ...first.hero, x: WIDTH - 1 - first.hero.x });

    const objects = map.objects ?? [];
    for (const object of objects) {
      expect(objects).toContainEqual({
        ...object,
        x: WIDTH - 1 - object.x,
        ...(object.type === "town" ? { owner: 1 - object.owner } : {}),
      });
    }
    expect(
      objects
        .filter((object) => object.type === "town")
        .map((town) => town.owner)
        .toSorted(),
    ).toEqual([0, 1]);
    expect(
      objects
        .filter((object) => object.type === "guard")
        .map(({ x, y, creature, count }) => ({ x, y, creature, count })),
    ).toEqual([
      { x: 15, y: 6, creature: "armsman", count: 8 },
      { x: 15, y: 18, creature: "armsman", count: 8 },
    ]);
    expect(objects.filter((object) => object.type === "pile")).toHaveLength(8);
    expect(
      objects.filter((object) => object.type === "mine" && object.kind === "gold-mine"),
    ).toHaveLength(4);
    expect(
      objects.filter((object) => object.type === "mine" && object.kind === "gem-pond"),
    ).toHaveLength(2);
  });

  it("оба игрока достигают обеих наград; тракт дешевле трудного южного прохода", () => {
    const map = loadRivalsMap("two-routes");
    const created = createGame(map, 1, loadDefaults());
    if (!created.ok) throw new Error(JSON.stringify(created.errors));

    const roadCosts: number[] = [];
    const roughCosts: number[] = [];
    for (const hero of created.state.heroes) {
      const targetX = hero.owner === 0 ? 19 : 11;
      const roadTarget = created.state.objects.find(
        (object) => object.type === "mine" && object.x === targetX && object.y === 8,
      );
      const roughTarget = created.state.objects.find(
        (object) => object.type === "mine" && object.x === targetX && object.y === 20,
      );
      if (roadTarget === undefined || roughTarget === undefined) {
        throw new Error("Нет награды у одного из проходов");
      }

      const roadPath = findPath(withOnlyPass(created.state, 6), hero.id, roadTarget);
      const roughPath = findPath(withOnlyPass(created.state, 18), hero.id, roughTarget);
      expect(roadPath.found).toBe(true);
      expect(roughPath.found).toBe(true);
      if (!roadPath.found || !roughPath.found) throw new Error("Маршрут недостижим");
      roadCosts.push(roadPath.cost);
      roughCosts.push(roughPath.cost);
    }

    expect(roadCosts[0]).toBe(roadCosts[1]);
    expect(roughCosts[0]).toBe(roughCosts[1]);
    expect(roadCosts[0]).toBeLessThan(roughCosts[0] ?? 0);
  });

  it("две компьютерные дымовые партии завершаются без ошибок", () => {
    const map = loadRivalsMap("two-routes");
    const content = loadDefaults();
    for (const seed of [1, 2]) {
      const created = createGame(map, seed, content);
      if (!created.ok) throw new Error(JSON.stringify(created.errors));
      const game = playComputerGame(created.state, map.daysLimit ?? 120);
      expect(game.problems).toEqual([]);
      expect(game.state.outcome).toBe("victory");
      expect(game.state.winner).not.toBeNull();
    }
  }, 60_000);
});
