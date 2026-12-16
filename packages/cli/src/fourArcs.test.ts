// Геометрия и маршруты проверяются отдельно от результатов партий ИИ.
import { createGame, findPath, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const SIZE = 35;
const CENTER = 17;
const RING_LOW = 10;
const RING_HIGH = 24;
const GUARDED_GATES = [
  { x: 16, y: 10 },
  { x: 24, y: 16 },
  { x: 18, y: 24 },
  { x: 10, y: 18 },
] as const;
const BYPASS_GATES = [
  { x: 21, y: 10 },
  { x: 24, y: 21 },
  { x: 13, y: 24 },
  { x: 10, y: 13 },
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
  { type: "pile", x: 13, y: 2, resource: "gold", amount: 800 },
  { type: "pile", x: 21, y: 2, resource: "wood", amount: 6 },
  { type: "pile", x: 15, y: 6, resource: "ore", amount: 6 },
  { type: "mine", x: 13, y: 6, kind: "gold-mine" },
  { type: "mine", x: 21, y: 6, kind: "sawmill" },
  { type: "mine", x: 15, y: 8, kind: "ore-pit" },
  { type: "pile", x: 21, y: 9, resource: "gold", amount: 700 },
];

function rotate90(point: { readonly x: number; readonly y: number }) {
  return { x: SIZE - 1 - point.y, y: point.x };
}

function rotateHomeObject(object: HomeObject): HomeObject {
  return { ...object, ...rotate90(object) };
}

describe("Четыре дуги", () => {
  it("четыре старта и центральное кольцо точно повторяются поворотом на 90 градусов", () => {
    const map = loadRivalsMap("four-arcs");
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
      }
    }
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const onRing =
          x >= RING_LOW &&
          x <= RING_HIGH &&
          y >= RING_LOW &&
          y <= RING_HIGH &&
          (x === RING_LOW || x === RING_HIGH || y === RING_LOW || y === RING_HIGH);
        const opening = [...GUARDED_GATES, ...BYPASS_GATES].some(
          (gate) => gate.x === x && gate.y === y,
        );
        expect(map.terrain[y]?.[x]).toBe(onRing && !opening ? "#" : ".");
      }
    }
    for (let y = RING_LOW + 1; y < RING_HIGH; y += 1) {
      expect(map.terrain[y]?.slice(RING_LOW + 1, RING_HIGH)).toBe(
        ".".repeat(RING_HIGH - RING_LOW - 1),
      );
    }

    const first = map.players[0];
    if (first === undefined) throw new Error("Нет первого старта");
    const playerStarts = map.players.map((player) => player.hero);
    for (const [index, player] of map.players.entries()) {
      const next = playerStarts[(index + 1) % 4];
      expect(player.resources).toEqual(first.resources);
      expect({ ...player.hero, x: 0, y: 0 }).toEqual({ ...first.hero, x: 0, y: 0 });
      expect(next).toEqual({ ...player.hero, ...rotate90(player.hero) });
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
    expect(guards.map(({ x, y }) => ({ x, y }))).toEqual(GUARDED_GATES);
    expect(guards.every((guard) => guard.creature === "armsman" && guard.count === 8)).toBe(true);
    expect(objects).toContainEqual({ type: "mine", x: CENTER, y: CENTER, kind: "gem-pond" });
    expect(objects.filter((object) => object.type === "pile")).toHaveLength(16);
    for (const kind of ["gold-mine", "sawmill", "ore-pit"]) {
      expect(
        objects.filter((object) => object.type === "mine" && object.kind === kind),
      ).toHaveLength(4);
    }

    let homeObjects = [...BASE_HOME];
    for (let side = 0; side < 4; side += 1) {
      for (const homeObject of homeObjects) {
        const actual = objects.find(({ x, y }) => x === homeObject.x && y === homeObject.y);
        expect(actual).toMatchObject(homeObject);
      }
      homeObjects = homeObjects.map(rotateHomeObject);
    }
  });

  it("каждый игрок имеет равный обход и более короткий охраняемый путь к центру", () => {
    const map = loadRivalsMap("four-arcs");
    const created = createGame(map, 1, loadDefaults());
    if (!created.ok) throw new Error(JSON.stringify(created.errors));
    const centerMine = created.state.objects.find(
      (object) => object.type === "mine" && object.kind === "gem-pond",
    );
    if (centerMine === undefined) throw new Error("Нет центрального самоцветного пруда");

    const guardApproachCosts: number[] = [];
    const bypassCosts: number[] = [];
    const shortcutCosts: number[] = [];
    const townCosts: number[] = [];
    const homeCosts: number[][] = [];

    for (const [owner, hero] of created.state.heroes.entries()) {
      const gate = GUARDED_GATES[owner];
      if (gate === undefined) throw new Error("Нет короткого створа");
      const guard = created.state.objects.find(
        (object) => object.type === "guard" && object.x === gate.x && object.y === gate.y,
      );
      if (guard === undefined) throw new Error("Нет охраны короткого створа");

      const approach = findPath(created.state, hero.id, guard);
      expect(approach.found).toBe(true);
      if (!approach.found) throw new Error("Короткий створ недостижим");
      guardApproachCosts.push(approach.cost);

      const bypass = findPath(created.state, hero.id, centerMine);
      expect(bypass.found).toBe(true);
      if (!bypass.found) throw new Error("Открытый обход не ведёт к центру");
      bypassCosts.push(bypass.cost);

      const afterShortcut = {
        ...created.state,
        objects: created.state.objects.filter((object) => object.id !== guard.id),
      };
      const shortcut = findPath(afterShortcut, hero.id, centerMine);
      expect(shortcut.found).toBe(true);
      if (!shortcut.found) throw new Error("Центр недостижим после снятия своей охраны");
      expect(shortcut.cost).toBeLessThan(bypass.cost);
      shortcutCosts.push(shortcut.cost);

      const town = created.state.objects.find(
        (object) => object.type === "town" && object.owner === hero.owner,
      );
      if (town === undefined) throw new Error("Нет своего города");
      const townPath = findPath(created.state, hero.id, town);
      expect(townPath.found).toBe(true);
      if (!townPath.found) throw new Error("Свой город недостижим");
      townCosts.push(townPath.cost);

      let homeObjects = [...BASE_HOME];
      for (let side = 0; side < owner; side += 1) {
        homeObjects = homeObjects.map(rotateHomeObject);
      }
      const costsForSide: number[] = [];
      for (const homeObject of homeObjects) {
        const target = created.state.objects.find(
          (object) => object.x === homeObject.x && object.y === homeObject.y,
        );
        if (target === undefined) throw new Error("Нет домашнего объекта");
        const path = findPath(created.state, hero.id, target);
        expect(path.found).toBe(true);
        if (!path.found) throw new Error("Домашний объект недостижим");
        costsForSide.push(path.cost);
      }
      homeCosts.push(costsForSide);
    }

    expect(guardApproachCosts.every((cost) => cost === guardApproachCosts[0])).toBe(true);
    expect(bypassCosts.every((cost) => cost === bypassCosts[0])).toBe(true);
    expect(shortcutCosts.every((cost) => cost === shortcutCosts[0])).toBe(true);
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
    const map = loadRivalsMap("four-arcs");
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
