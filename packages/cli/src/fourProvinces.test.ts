// Логика зон и маршрутов проверяется отдельно от результатов партий ИИ.
import { createGame, findPath, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const SIZE = 41;
const OUTER_GATES = [
  { x: 14, y: 10 },
  { x: 30, y: 14 },
  { x: 26, y: 30 },
  { x: 10, y: 26 },
] as const;
const INNER_GATES = [
  { x: 20, y: 17 },
  { x: 23, y: 20 },
  { x: 20, y: 23 },
  { x: 17, y: 20 },
] as const;
const FRONTIER_PILES = [
  { x: 13, y: 13 },
  { x: 27, y: 13 },
  { x: 27, y: 27 },
  { x: 13, y: 27 },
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
  { type: "pile", x: 4, y: 8, resource: "gold", amount: 800 },
  { type: "pile", x: 8, y: 4, resource: "wood", amount: 6 },
  { type: "pile", x: 2, y: 6, resource: "ore", amount: 6 },
  { type: "pile", x: 8, y: 8, resource: "gold", amount: 700 },
  { type: "mine", x: 4, y: 12, kind: "gold-mine" },
  { type: "mine", x: 8, y: 12, kind: "sawmill" },
  { type: "mine", x: 12, y: 8, kind: "ore-pit" },
];

function rotate90(point: { readonly x: number; readonly y: number }) {
  return { x: SIZE - 1 - point.y, y: point.x };
}

function rotateHomeObject(object: HomeObject): HomeObject {
  return { ...object, ...rotate90(object) };
}

describe("Четыре провинции", () => {
  it("четыре домашних зоны, общий пояс и центр симметричны поворотом на 90 градусов", () => {
    const map = loadRivalsMap("four-provinces");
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
        const onOuterBoundary =
          ((y === 10 || y === 30) && x >= 10 && x <= 30) ||
          ((x === 10 || x === 30) && y >= 10 && y <= 30);
        const outerWall =
          onOuterBoundary && !OUTER_GATES.some((gate) => gate.x === x && gate.y === y);
        const outerSpoke = (x === 20 && (y <= 10 || y >= 30)) || (y === 20 && (x <= 10 || x >= 30));
        const onInnerBoundary =
          (x >= 17 && x <= 23 && (y === 17 || y === 23)) ||
          (y >= 17 && y <= 23 && (x === 17 || x === 23));
        const innerWall =
          onInnerBoundary && !INNER_GATES.some((gate) => gate.x === x && gate.y === y);
        expect(map.terrain[y]?.[x]).toBe(outerWall || outerSpoke || innerWall ? "#" : ".");
      }
    }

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
    expect(guards.map(({ x, y, count }) => ({ x, y, count }))).toEqual([
      { ...OUTER_GATES[0], count: 6 },
      { ...OUTER_GATES[1], count: 6 },
      { ...OUTER_GATES[2], count: 6 },
      { ...OUTER_GATES[3], count: 6 },
      { ...INNER_GATES[0], count: 10 },
      { ...INNER_GATES[1], count: 10 },
      { ...INNER_GATES[2], count: 10 },
      { ...INNER_GATES[3], count: 10 },
    ]);
    expect(guards.every((guard) => guard.creature === "armsman")).toBe(true);
    expect(objects.filter((object) => object.type === "pile")).toHaveLength(20);
    for (const kind of ["gold-mine", "sawmill", "ore-pit"]) {
      expect(
        objects.filter((object) => object.type === "mine" && object.kind === kind),
      ).toHaveLength(4);
    }
    expect(objects).toContainEqual({ type: "mine", x: 20, y: 20, kind: "gem-pond" });

    let homeObjects = [...BASE_HOME];
    for (let side = 0; side < 4; side += 1) {
      for (const homeObject of homeObjects) {
        const actual = objects.find(({ x, y }) => x === homeObject.x && y === homeObject.y);
        expect(actual).toMatchObject(homeObject);
      }
      homeObjects = homeObjects.map(rotateHomeObject);
    }
  });

  it("равные домашние пути ведут через первый створ в общий пояс, затем ко второму створу и центру", () => {
    const map = loadRivalsMap("four-provinces");
    const created = createGame(map, 1, loadDefaults());
    if (!created.ok) throw new Error(JSON.stringify(created.errors));
    const centerMine = created.state.objects.find(
      (object) => object.type === "mine" && object.kind === "gem-pond",
    );
    if (centerMine === undefined) throw new Error("Нет центрального самоцветного пруда");

    const outerCosts: number[] = [];
    const frontierCosts: number[] = [];
    const innerCosts: number[] = [];
    const centerCosts: number[] = [];
    const townCosts: number[] = [];
    const homeCosts: number[][] = [];

    for (const [owner, hero] of created.state.heroes.entries()) {
      const outerGate = OUTER_GATES[owner];
      const innerGate = INNER_GATES[owner];
      const frontier = FRONTIER_PILES[owner];
      if (outerGate === undefined || innerGate === undefined || frontier === undefined) {
        throw new Error("Нет объектов домашнего маршрута");
      }
      const outerGuard = created.state.objects.find(
        (object) => object.type === "guard" && object.x === outerGate.x && object.y === outerGate.y,
      );
      const innerGuard = created.state.objects.find(
        (object) => object.type === "guard" && object.x === innerGate.x && object.y === innerGate.y,
      );
      const frontierPile = created.state.objects.find(
        (object) => object.type === "pile" && object.x === frontier.x && object.y === frontier.y,
      );
      if (outerGuard === undefined || innerGuard === undefined || frontierPile === undefined) {
        throw new Error("Не найдено звено маршрута");
      }

      const outerApproach = findPath(created.state, hero.id, outerGuard);
      expect(outerApproach.found).toBe(true);
      if (!outerApproach.found) throw new Error("Первый створ недостижим");
      outerCosts.push(outerApproach.cost);
      expect(findPath(created.state, hero.id, frontierPile).found).toBe(false);

      const afterOuterGate = {
        ...created.state,
        objects: created.state.objects.filter((object) => object.id !== outerGuard.id),
      };
      const frontierPath = findPath(afterOuterGate, hero.id, frontierPile);
      expect(frontierPath.found).toBe(true);
      if (!frontierPath.found) throw new Error("Общий пояс недостижим после первого створа");
      frontierCosts.push(frontierPath.cost);

      const innerApproach = findPath(afterOuterGate, hero.id, innerGuard);
      expect(innerApproach.found).toBe(true);
      if (!innerApproach.found) throw new Error("Второй створ недостижим из общего пояса");
      innerCosts.push(innerApproach.cost);
      expect(findPath(afterOuterGate, hero.id, centerMine).found).toBe(false);

      const afterInnerGate = {
        ...afterOuterGate,
        objects: afterOuterGate.objects.filter((object) => object.id !== innerGuard.id),
      };
      const centerPath = findPath(afterInnerGate, hero.id, centerMine);
      expect(centerPath.found).toBe(true);
      if (!centerPath.found) throw new Error("Центр недостижим после второго створа");
      centerCosts.push(centerPath.cost);

      const town = created.state.objects.find(
        (object) => object.type === "town" && object.owner === hero.owner,
      );
      if (town === undefined) throw new Error("Нет своего города");
      const townPath = findPath(created.state, hero.id, town);
      expect(townPath.found).toBe(true);
      if (!townPath.found) throw new Error("Свой город недостижим");
      townCosts.push(townPath.cost);

      let localObjects = [...BASE_HOME];
      for (let side = 0; side < owner; side += 1) {
        localObjects = localObjects.map(rotateHomeObject);
      }
      const costsForSide: number[] = [];
      for (const localObject of localObjects) {
        const target = created.state.objects.find(
          (object) => object.x === localObject.x && object.y === localObject.y,
        );
        if (target === undefined) throw new Error("Нет домашнего объекта");
        const path = findPath(created.state, hero.id, target);
        expect(path.found).toBe(true);
        if (!path.found) throw new Error("Домашний объект недостижим");
        costsForSide.push(path.cost);
      }
      homeCosts.push(costsForSide);

      for (const enemyTown of created.state.objects.filter(
        (object) => object.type === "town" && object.owner !== hero.owner,
      )) {
        expect(findPath(created.state, hero.id, enemyTown).found).toBe(false);
      }
    }

    expect(outerCosts.every((cost) => cost === outerCosts[0])).toBe(true);
    expect(frontierCosts.every((cost) => cost === frontierCosts[0])).toBe(true);
    expect(innerCosts.every((cost) => cost === innerCosts[0])).toBe(true);
    expect(centerCosts.every((cost) => cost === centerCosts[0])).toBe(true);
    expect(townCosts.every((cost) => cost === townCosts[0])).toBe(true);
    expect(homeCosts.every((costs) => JSON.stringify(costs) === JSON.stringify(homeCosts[0]))).toBe(
      true,
    );

    const noGuards = {
      ...created.state,
      objects: created.state.objects.filter((object) => object.type !== "guard"),
    };
    for (const hero of created.state.heroes) {
      for (const town of noGuards.objects.filter((object) => object.type === "town")) {
        expect(findPath(noGuards, hero.id, town).found).toBe(true);
      }
    }
  });

  it("две компьютерные дымовые партии завершаются без ошибок", () => {
    const map = loadRivalsMap("four-provinces");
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
