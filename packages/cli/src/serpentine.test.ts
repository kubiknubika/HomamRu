// Геометрия последовательного маршрута проверяется отдельно от партий ИИ.
import { createGame, findPath, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const WIDTH = 35;
const HEIGHT = 29;

const ENTRANCES = [
  { x: 10, y: 4, owner: 0 },
  { x: 24, y: 24, owner: 1 },
] as const;
const WINDING_OPENINGS = [
  { x: 20, y: 6 },
  { x: 14, y: 10 },
  { x: 20, y: 18 },
  { x: 14, y: 22 },
] as const;
const CENTRAL_MINES = [
  { x: 16, y: 2, kind: "gold-mine" },
  { x: 18, y: 26, kind: "gold-mine" },
  { x: 12, y: 8, kind: "sawmill" },
  { x: 22, y: 20, kind: "sawmill" },
  { x: 12, y: 14, kind: "ore-pit" },
  { x: 22, y: 14, kind: "ore-pit" },
] as const;

type HomeObject =
  | {
      readonly type: "pile";
      readonly x: number;
      readonly y: number;
      readonly resource: "gold" | "wood" | "ore";
      readonly amount: number;
    }
  | {
      readonly type: "mine";
      readonly x: number;
      readonly y: number;
      readonly kind: "gold-mine" | "sawmill" | "ore-pit";
    };

const BASE_HOME: readonly HomeObject[] = [
  { type: "pile", x: 2, y: 2, resource: "gold", amount: 800 },
  { type: "pile", x: 2, y: 7, resource: "wood", amount: 6 },
  { type: "pile", x: 7, y: 3, resource: "ore", amount: 6 },
  { type: "mine", x: 2, y: 10, kind: "gold-mine" },
  { type: "mine", x: 8, y: 8, kind: "sawmill" },
  { type: "mine", x: 7, y: 12, kind: "ore-pit" },
];

function rotate180(point: { readonly x: number; readonly y: number }) {
  return { x: WIDTH - 1 - point.x, y: HEIGHT - 1 - point.y };
}

function rotateHomeObject(object: HomeObject): HomeObject {
  return { ...object, ...rotate180(object) };
}

describe("Серпантин", () => {
  it("два равных старта соединены зеркальным коридором с четырьмя сменами направления", () => {
    const map = loadRivalsMap("serpentine");
    expect(map.terrain).toHaveLength(HEIGHT);
    expect(map.terrain.every((row) => row.length === WIDTH)).toBe(true);
    expect(map.players).toHaveLength(2);
    expect(map.daysLimit).toBe(120);
    expect(map.players.map((player) => player.kind ?? "human")).toEqual(["human", "computer"]);

    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        expect(map.terrain[y]?.[x]).toBe(map.terrain[HEIGHT - 1 - y]?.[WIDTH - 1 - x]);
        const expected =
          x === 10
            ? y === 4
              ? "."
              : "#"
            : x === 24
              ? y === 24
                ? "."
                : "#"
              : [6, 10, 18, 22].includes(y) && x >= 11 && x <= 23
                ? WINDING_OPENINGS.some((opening) => opening.x === x && opening.y === y)
                  ? "."
                  : "#"
                : ".";
        expect(map.terrain[y]?.[x]).toBe(expected);
      }
    }

    const first = map.players[0];
    const second = map.players[1];
    if (first === undefined || second === undefined) throw new Error("Нет двух стартов");
    expect(first.hero).toMatchObject({ x: 4, y: 4 });
    expect(second.hero).toEqual({ ...first.hero, ...rotate180(first.hero) });
    expect(first.resources).toEqual(second.resources);

    const objects = map.objects ?? [];
    for (const object of objects) {
      expect(objects).toContainEqual({
        ...object,
        ...rotate180(object),
        ...(object.type === "town" ? { owner: 1 - object.owner } : {}),
      });
    }
    const towns = objects.filter((object) => object.type === "town");
    expect(towns.map((town) => town.owner).toSorted()).toEqual([0, 1]);
    expect(towns.every((town) => town.buildings?.join(",") === "tavern,fort,militia-yard")).toBe(
      true,
    );
    const guards = objects.filter((object) => object.type === "guard");
    expect(guards.map(({ x, y, creature, count }) => ({ x, y, creature, count }))).toEqual(
      ENTRANCES.map(({ x, y }) => ({ x, y, creature: "armsman", count: 8 })),
    );
    for (const mine of CENTRAL_MINES) {
      expect(objects).toContainEqual({ type: "mine", ...mine });
    }
    expect(objects.filter((object) => object.type === "pile")).toHaveLength(6);
    for (const kind of ["gold-mine", "sawmill", "ore-pit"]) {
      expect(
        objects.filter((object) => object.type === "mine" && object.kind === kind),
      ).toHaveLength(4);
    }

    let homeObjects = [...BASE_HOME];
    for (let owner = 0; owner < 2; owner += 1) {
      for (const homeObject of homeObjects) {
        const actual = objects.find(({ x, y }) => x === homeObject.x && y === homeObject.y);
        expect(actual).toMatchObject(homeObject);
      }
      homeObjects = homeObjects.map(rotateHomeObject);
    }
  });

  it("свой створ открывает все этапы серпантина, а дальний закрыт до боя", () => {
    const map = loadRivalsMap("serpentine");
    const created = createGame(map, 1, loadDefaults());
    if (!created.ok) throw new Error(JSON.stringify(created.errors));

    const ownCosts: number[] = [];
    const farCosts: number[] = [];
    for (const hero of created.state.heroes) {
      const ownEntrance = ENTRANCES.find((entrance) => entrance.owner === hero.owner);
      const farEntrance = ENTRANCES.find((entrance) => entrance.owner !== hero.owner);
      if (ownEntrance === undefined || farEntrance === undefined)
        throw new Error("Нет двух створов");
      const ownGuard = created.state.objects.find(
        (object) =>
          object.type === "guard" && object.x === ownEntrance.x && object.y === ownEntrance.y,
      );
      const farGuard = created.state.objects.find(
        (object) =>
          object.type === "guard" && object.x === farEntrance.x && object.y === farEntrance.y,
      );
      if (ownGuard === undefined || farGuard === undefined)
        throw new Error("Не найдены стражи створов");

      const ownPath = findPath(created.state, hero.id, ownGuard);
      expect(ownPath.found).toBe(true);
      expect(findPath(created.state, hero.id, farGuard).found).toBe(false);
      if (!ownPath.found) throw new Error("Свой створ недостижим");
      ownCosts.push(ownPath.cost);
      for (const opening of WINDING_OPENINGS) {
        expect(findPath(created.state, hero.id, opening).found).toBe(false);
      }
      for (const mine of CENTRAL_MINES) {
        expect(findPath(created.state, hero.id, mine).found).toBe(false);
      }

      const openedHome = {
        ...created.state,
        objects: created.state.objects.filter((object) => object.id !== ownGuard.id),
      };
      const farPath = findPath(openedHome, hero.id, farGuard);
      expect(farPath.found).toBe(true);
      if (!farPath.found) throw new Error("Проход не соединён с дальним створом");
      farCosts.push(farPath.cost);
      for (const opening of WINDING_OPENINGS) {
        expect(findPath(openedHome, hero.id, opening).found).toBe(true);
      }
      for (const mine of CENTRAL_MINES) {
        expect(findPath(openedHome, hero.id, mine).found).toBe(true);
      }

      const town = created.state.objects.find(
        (object) => object.type === "town" && object.owner === hero.owner,
      );
      if (town === undefined) throw new Error("Нет своего города");
      expect(findPath(created.state, hero.id, town).found).toBe(true);
      let homeObjects = [...BASE_HOME];
      if (hero.owner === 1) homeObjects = homeObjects.map(rotateHomeObject);
      for (const homeObject of homeObjects) {
        const target = created.state.objects.find(
          (object) => object.x === homeObject.x && object.y === homeObject.y,
        );
        if (target === undefined) throw new Error("Нет домашнего объекта");
        expect(findPath(created.state, hero.id, target).found).toBe(true);
      }
    }
    expect(ownCosts[0]).toBe(ownCosts[1]);
    expect(farCosts[0]).toBe(farCosts[1]);
  });

  it("две компьютерные дымовые партии завершаются без ошибок", () => {
    const map = loadRivalsMap("serpentine");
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
