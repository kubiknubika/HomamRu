// Кольцевая сеть и ресурсные ответвления проверяются отдельно от результатов партий ИИ.
import { createGame, findPath, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const SIZE = 41;
const LOOP_LOW = 12;
const LOOP_HIGH = 28;

const OUTPOSTS = [
  {
    entry: { x: 20, y: 13 },
    guard: { x: 20, y: 14 },
    mine: { x: 20, y: 17 },
    corridor: [
      { x: 20, y: 15 },
      { x: 20, y: 16 },
    ],
  },
  {
    entry: { x: 27, y: 20 },
    guard: { x: 26, y: 20 },
    mine: { x: 23, y: 20 },
    corridor: [
      { x: 25, y: 20 },
      { x: 24, y: 20 },
    ],
  },
  {
    entry: { x: 20, y: 27 },
    guard: { x: 20, y: 26 },
    mine: { x: 20, y: 23 },
    corridor: [
      { x: 20, y: 25 },
      { x: 20, y: 24 },
    ],
  },
  {
    entry: { x: 13, y: 20 },
    guard: { x: 14, y: 20 },
    mine: { x: 17, y: 20 },
    corridor: [
      { x: 15, y: 20 },
      { x: 16, y: 20 },
    ],
  },
] as const;

const SPUR_CELLS = OUTPOSTS.flatMap(({ entry, guard, mine, corridor }) => [
  entry,
  guard,
  ...corridor,
  mine,
]);
const ADJACENT_OUTPOSTS = [
  [0, 3],
  [0, 1],
  [1, 2],
  [2, 3],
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
  { type: "pile", x: 4, y: 4, resource: "gold", amount: 800 },
  { type: "pile", x: 4, y: 8, resource: "wood", amount: 6 },
  { type: "pile", x: 8, y: 4, resource: "wood", amount: 6 },
  { type: "pile", x: 8, y: 10, resource: "ore", amount: 6 },
  { type: "pile", x: 10, y: 8, resource: "ore", amount: 6 },
  { type: "mine", x: 4, y: 10, kind: "gold-mine" },
  { type: "mine", x: 10, y: 4, kind: "gold-mine" },
  { type: "mine", x: 7, y: 11, kind: "sawmill" },
  { type: "mine", x: 11, y: 7, kind: "sawmill" },
  { type: "mine", x: 10, y: 10, kind: "ore-pit" },
];

function rotate90(point: { readonly x: number; readonly y: number }) {
  return { x: SIZE - 1 - point.y, y: point.x };
}

function rotateHomeObject(object: HomeObject): HomeObject {
  return { ...object, ...rotate90(object) };
}

describe("Внешний круг", () => {
  it("четыре равных дома и кольцевой тракт симметричны поворотом на 90 градусов", () => {
    const map = loadRivalsMap("outer-loop");
    expect(map.terrain).toHaveLength(SIZE);
    expect(map.terrain.every((row) => row.length === SIZE)).toBe(true);
    expect(map.players).toHaveLength(4);
    expect(map.daysLimit).toBe(120);
    expect(map.players.map((player) => player.kind ?? "human")).toEqual([
      "human",
      "computer",
      "computer",
      "computer",
    ]);

    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        expect(map.terrain[y]?.[x]).toBe(map.terrain[x]?.[SIZE - 1 - y]);
        const onLoop =
          x >= LOOP_LOW &&
          x <= LOOP_HIGH &&
          y >= LOOP_LOW &&
          y <= LOOP_HIGH &&
          (x === LOOP_LOW || x === LOOP_HIGH || y === LOOP_LOW || y === LOOP_HIGH);
        const onIsland = x >= 13 && x <= 27 && y >= 13 && y <= 27;
        const outerWall = (x === 20 && (y <= 11 || y >= 29)) || (y === 20 && (x <= 11 || x >= 29));
        const spur = SPUR_CELLS.some((cell) => cell.x === x && cell.y === y);
        const blocked = (onIsland && !spur) || outerWall;
        expect(map.terrain[y]?.[x]).toBe(onLoop ? "=" : blocked ? "#" : ".");
      }
    }
    expect(map.terrain.flatMap((row) => [...row]).filter((cell) => cell === "=")).toHaveLength(64);

    const first = map.players[0];
    if (first === undefined) throw new Error("Нет первого старта");
    for (const [index, player] of map.players.entries()) {
      const next = map.players[(index + 1) % 4];
      expect(player.resources).toEqual(first.resources);
      expect({ ...player.hero, x: 0, y: 0 }).toEqual({ ...first.hero, x: 0, y: 0 });
      expect(next?.hero).toEqual({ ...player.hero, ...rotate90(player.hero) });
    }

    const objects = map.objects ?? [];
    for (const object of objects) {
      expect(objects).toContainEqual({
        ...object,
        ...rotate90(object),
        ...(object.type === "town" ? { owner: (object.owner + 1) % 4 } : {}),
      });
    }
    const towns = objects.filter((object) => object.type === "town");
    expect(towns.map((town) => town.owner).toSorted()).toEqual([0, 1, 2, 3]);
    expect(towns.every((town) => town.buildings?.join(",") === "tavern,fort,militia-yard")).toBe(
      true,
    );
    const guards = objects.filter((object) => object.type === "guard");
    expect(guards.map(({ x, y, creature, count }) => ({ x, y, creature, count }))).toEqual(
      OUTPOSTS.map(({ guard }) => ({
        ...guard,
        creature: "armsman",
        count: 8,
      })),
    );
    for (const outpost of OUTPOSTS) {
      expect(objects).toContainEqual({ type: "mine", ...outpost.mine, kind: "gold-mine" });
    }
    expect(objects.filter((object) => object.type === "pile")).toHaveLength(20);
    expect(
      objects.filter((object) => object.type === "mine" && object.kind === "gold-mine"),
    ).toHaveLength(12);
    expect(
      objects.filter((object) => object.type === "mine" && object.kind === "sawmill"),
    ).toHaveLength(8);
    expect(
      objects.filter((object) => object.type === "mine" && object.kind === "ore-pit"),
    ).toHaveLength(4);

    let homeObjects = [...BASE_HOME];
    for (let owner = 0; owner < 4; owner += 1) {
      for (const homeObject of homeObjects) {
        const actual = objects.find(({ x, y }) => x === homeObject.x && y === homeObject.y);
        expect(actual).toMatchObject(homeObject);
      }
      homeObjects = homeObjects.map(rotateHomeObject);
    }
  });

  it("кольцо остаётся проходимым, а четыре шахты требуют боя со своим стражем", () => {
    const map = loadRivalsMap("outer-loop");
    const created = createGame(map, 1, loadDefaults());
    if (!created.ok) throw new Error(JSON.stringify(created.errors));

    const towns = created.state.objects.filter((object) => object.type === "town");
    const approachCosts: number[][] = [];
    for (const [owner, hero] of created.state.heroes.entries()) {
      for (const town of towns) {
        expect(findPath(created.state, hero.id, town).found).toBe(true);
      }
      expect(findPath(created.state, hero.id, { x: 20, y: 20 }).found).toBe(false);

      const adjacentOutposts = ADJACENT_OUTPOSTS[owner];
      if (adjacentOutposts === undefined) throw new Error("Нет соседних ответвлений");
      const adjacent = new Set<number>(adjacentOutposts);
      const costsToAdjacent: number[] = [];
      for (const [outpostIndex, outpost] of OUTPOSTS.entries()) {
        const guard = created.state.objects.find(
          (object) =>
            object.type === "guard" && object.x === outpost.guard.x && object.y === outpost.guard.y,
        );
        const mine = created.state.objects.find(
          (object) =>
            object.type === "mine" && object.x === outpost.mine.x && object.y === outpost.mine.y,
        );
        if (guard === undefined || mine === undefined)
          throw new Error("Нет кольцевой шахты или охраны");
        const approach = findPath(created.state, hero.id, guard);
        expect(approach.found).toBe(true);
        if (!approach.found) throw new Error("Нельзя подойти к охраняемой шахте");
        expect(findPath(created.state, hero.id, mine).found).toBe(false);

        if (adjacent.has(outpostIndex)) {
          costsToAdjacent.push(approach.cost);
        }

        const cleared = {
          ...created.state,
          objects: created.state.objects.filter((object) => object.id !== guard.id),
        };
        expect(findPath(cleared, hero.id, mine).found).toBe(true);
      }
      expect(costsToAdjacent).toHaveLength(2);
      expect(costsToAdjacent[0]).toBe(costsToAdjacent[1]);
      approachCosts.push(costsToAdjacent);
    }
    expect(approachCosts.every((costs) => costs[0] === approachCosts[0]?.[0])).toBe(true);
  });

  it("две компьютерные дымовые партии завершаются без ошибок", () => {
    const map = loadRivalsMap("outer-loop");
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
