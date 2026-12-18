// Три соседних сектора спорят за отдельные рубежи; центр не является единственной целью.
import { createGame, findPath, playComputerGame } from "@homamru/core";
import type { GameState } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const SIZE = 41;

const GATES = [
  { x: 20, y: 14, mine: { x: 20, y: 15 }, owners: [0, 1] },
  { x: 14, y: 20, mine: { x: 13, y: 20 }, owners: [0, 2] },
  { x: 26, y: 20, mine: { x: 27, y: 20 }, owners: [1, 2] },
] as const;

const HOME_PACKAGES = [
  [
    { x: 5, y: 8, type: "pile", item: "gold", amount: 800 },
    { x: 8, y: 11, type: "pile", item: "wood", amount: 6 },
    { x: 11, y: 8, type: "pile", item: "ore", amount: 6 },
    { x: 5, y: 11, type: "mine", item: "gold-mine" },
    { x: 11, y: 11, type: "mine", item: "sawmill" },
    { x: 8, y: 14, type: "mine", item: "ore-pit" },
  ],
  [
    { x: 35, y: 8, type: "pile", item: "gold", amount: 800 },
    { x: 32, y: 11, type: "pile", item: "wood", amount: 6 },
    { x: 29, y: 8, type: "pile", item: "ore", amount: 6 },
    { x: 35, y: 11, type: "mine", item: "gold-mine" },
    { x: 29, y: 11, type: "mine", item: "sawmill" },
    { x: 32, y: 14, type: "mine", item: "ore-pit" },
  ],
  [
    { x: 23, y: 32, type: "pile", item: "gold", amount: 800 },
    { x: 20, y: 29, type: "pile", item: "wood", amount: 6 },
    { x: 17, y: 32, type: "pile", item: "ore", amount: 6 },
    { x: 23, y: 29, type: "mine", item: "gold-mine" },
    { x: 17, y: 29, type: "mine", item: "sawmill" },
    { x: 20, y: 26, type: "mine", item: "ore-pit" },
  ],
] as const;

function withoutGuards(state: GameState, heroId: string): GameState {
  return {
    ...state,
    heroes: state.heroes.filter((hero) => hero.id === heroId),
    objects: state.objects.filter((object) => object.type !== "guard"),
  };
}

describe("Три узла", () => {
  it("три равных старта, три парных рубежа и закрытый каменный узел", () => {
    const map = loadRivalsMap("three-nodes");
    expect(map.terrain).toHaveLength(SIZE);
    expect(map.terrain.every((row) => row.length === SIZE)).toBe(true);
    expect(map.players).toHaveLength(3);
    expect(map.daysLimit).toBe(120);
    expect(map.players.map((player) => player.kind ?? "human")).toEqual([
      "human",
      "computer",
      "computer",
    ]);

    const starts = [
      { x: 8, y: 8 },
      { x: 32, y: 8 },
      { x: 20, y: 32 },
    ];
    const first = map.players[0];
    if (first === undefined) throw new Error("Нет стартов");
    for (const [index, player] of map.players.entries()) {
      expect(player.hero).toMatchObject(starts[index] ?? {});
      expect(player.resources).toEqual(first.resources);
      expect({ ...player.hero, x: 0, y: 0 }).toEqual({ ...first.hero, x: 0, y: 0 });
    }

    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        expect(map.terrain[y]?.[x]).toBe(map.terrain[y]?.[SIZE - 1 - x]);
      }
    }
    for (let y = 17; y <= 19; y += 1) {
      expect(map.terrain[y]?.slice(16, 25)).toBe("#".repeat(9));
    }
    for (let y = 13; y <= 15; y += 1) {
      expect(map.terrain[y]?.slice(19, 22)).toBe("...");
    }
    for (let y = 19; y <= 21; y += 1) {
      expect(map.terrain[y]?.slice(13, 16)).toBe("...");
      expect(map.terrain[y]?.slice(25, 28)).toBe("...");
    }

    const objects = map.objects ?? [];
    const ownerMirror = [1, 0, 2] as const;
    for (const object of objects.filter((item) => item.y < 26)) {
      expect(objects).toContainEqual({
        ...object,
        x: SIZE - 1 - object.x,
        ...(object.type === "town" ? { owner: ownerMirror[object.owner] } : {}),
      });
    }

    const towns = objects.filter((object) => object.type === "town");
    expect(towns.map((town) => town.owner).toSorted()).toEqual([0, 1, 2]);
    expect(towns.every((town) => town.buildings?.join(",") === "tavern,fort,militia-yard")).toBe(
      true,
    );
    expect(objects.filter((object) => object.type === "pile")).toHaveLength(9);
    expect(objects.filter((object) => object.type === "guard")).toHaveLength(3);
    expect(
      objects.filter((object) => object.type === "mine" && object.kind === "gold-mine"),
    ).toHaveLength(6);
    for (const kind of ["sawmill", "ore-pit"]) {
      expect(
        objects.filter((object) => object.type === "mine" && object.kind === kind),
      ).toHaveLength(3);
    }

    for (const [owner, homePackage] of HOME_PACKAGES.entries()) {
      for (const item of homePackage) {
        const object = objects.find(({ x, y }) => x === item.x && y === item.y);
        if (object === undefined) throw new Error(`Нет домашнего объекта игрока ${owner}`);
        expect(object).toMatchObject(
          item.type === "pile"
            ? { type: "pile", resource: item.item, amount: item.amount }
            : { type: "mine", kind: item.item },
        );
      }
    }

    for (const gate of GATES) {
      expect(objects).toContainEqual({
        type: "guard",
        x: gate.x,
        y: gate.y,
        creature: "armsman",
        count: 8,
      });
      expect(objects).toContainEqual({ type: "mine", ...gate.mine, kind: "gold-mine" });
    }
    expect(
      objects.some(
        (object) => object.x >= 16 && object.x <= 24 && object.y >= 17 && object.y <= 19,
      ),
    ).toBe(false);
  });

  it("каждый рубеж соединяет только соседнюю пару; посты равноудалены", () => {
    const map = loadRivalsMap("three-nodes");
    const created = createGame(map, 1, loadDefaults());
    if (!created.ok) throw new Error(JSON.stringify(created.errors));

    for (const gate of GATES) {
      const guard = created.state.objects.find(
        (object) => object.type === "guard" && object.x === gate.x && object.y === gate.y,
      );
      const mine = created.state.objects.find(
        (object) => object.type === "mine" && object.x === gate.mine.x && object.y === gate.mine.y,
      );
      if (guard === undefined || mine === undefined) throw new Error("Нет рубежа или награды");

      const observations = created.state.heroes.map((hero) => {
        const clearedGate = {
          ...created.state,
          objects: created.state.objects.filter((object) => object.id !== guard.id),
        };
        const approach = findPath(created.state, hero.id, guard);
        const beforeFight = findPath(created.state, hero.id, mine);
        const afterFight = findPath(clearedGate, hero.id, mine);
        return {
          adjacent: gate.owners.some((owner) => owner === hero.owner),
          approachCost: approach.found ? approach.cost : undefined,
          canReachGuard: approach.found,
          canReachMineBefore: beforeFight.found,
          mineCostAfter: afterFight.found ? afterFight.cost : undefined,
          canReachMineAfter: afterFight.found,
        };
      });

      for (const result of observations) {
        expect(result.canReachGuard).toBe(result.adjacent);
        expect(result.canReachMineBefore).toBe(false);
        expect(result.canReachMineAfter).toBe(result.adjacent);
      }
      const pair = observations.filter((result) => result.adjacent);
      const approachCosts = pair.map((result) => result.approachCost ?? 0);
      const mineCosts = pair.map((result) => result.mineCostAfter ?? 0);
      expect(approachCosts).toHaveLength(2);
      expect(mineCosts).toHaveLength(2);
      expect(Math.abs((approachCosts[0] ?? 0) - (approachCosts[1] ?? 0))).toBeLessThanOrEqual(100);
      expect(Math.abs((mineCosts[0] ?? 0) - (mineCosts[1] ?? 0))).toBeLessThanOrEqual(150);
    }

    for (const hero of created.state.heroes) {
      const state = withoutGuards(created.state, hero.id);
      for (const gate of GATES) {
        expect(findPath(state, hero.id, gate.mine).found).toBe(true);
      }
    }
  });

  it("две компьютерные дымовые партии завершаются без ошибок", () => {
    const map = loadRivalsMap("three-nodes");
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
