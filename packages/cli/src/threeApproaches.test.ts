// Равные старты и доступность трёх проходов проверяются отдельно от баланса ИИ.
import { createGame, findPath, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const SIZE = 33;
const CENTER = 16;

const HOME_PACKAGES = [
  [
    { x: 12, y: 1, type: "pile", item: "gold", amount: 800 },
    { x: 20, y: 1, type: "pile", item: "wood", amount: 6 },
    { x: 14, y: 5, type: "pile", item: "ore", amount: 6 },
    { x: 12, y: 5, type: "mine", item: "gold-mine" },
    { x: 20, y: 5, type: "mine", item: "sawmill" },
    { x: 14, y: 7, type: "mine", item: "ore-pit" },
  ],
  [
    { x: 1, y: 25, type: "pile", item: "gold", amount: 800 },
    { x: 9, y: 25, type: "pile", item: "wood", amount: 6 },
    { x: 3, y: 21, type: "pile", item: "ore", amount: 6 },
    { x: 1, y: 21, type: "mine", item: "gold-mine" },
    { x: 9, y: 29, type: "mine", item: "sawmill" },
    { x: 3, y: 19, type: "mine", item: "ore-pit" },
  ],
  [
    { x: 31, y: 25, type: "pile", item: "gold", amount: 800 },
    { x: 23, y: 25, type: "pile", item: "wood", amount: 6 },
    { x: 29, y: 21, type: "pile", item: "ore", amount: 6 },
    { x: 31, y: 21, type: "mine", item: "gold-mine" },
    { x: 23, y: 29, type: "mine", item: "sawmill" },
    { x: 29, y: 19, type: "mine", item: "ore-pit" },
  ],
] as const;

const GUARD_POSITIONS = [
  { x: 16, y: 12 },
  { x: 12, y: 17 },
  { x: 20, y: 17 },
] as const;

describe("Три подступа", () => {
  it("три стартовых пакета равны, а центральный зал имеет ровно три входа", () => {
    const map = loadRivalsMap("three-approaches");
    expect(map.terrain).toHaveLength(SIZE);
    expect(map.terrain.every((row) => row.length === SIZE)).toBe(true);
    expect(map.players).toHaveLength(3);
    expect(map.daysLimit).toBe(120);
    expect(map.players.map((player) => player.kind ?? "human")).toEqual([
      "human",
      "computer",
      "computer",
    ]);

    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        expect(map.terrain[y]?.[x]).toBe(map.terrain[y]?.[SIZE - 1 - x]);
      }
    }
    for (let x = 13; x <= 19; x += 1) {
      expect(map.terrain[13]?.[x]).toBe(x === CENTER ? "." : "#");
      expect(map.terrain[19]?.[x]).toBe("#");
    }
    for (let y = 14; y <= 18; y += 1) {
      expect(map.terrain[y]?.[13]).toBe(y === 17 ? "." : "#");
      expect(map.terrain[y]?.[19]).toBe(y === 17 ? "." : "#");
    }
    for (let y = 14; y <= 18; y += 1) {
      expect(map.terrain[y]?.slice(14, 19)).toBe(".....");
    }

    const first = map.players[0];
    if (first === undefined) throw new Error("Нет первого старта");
    for (const player of map.players) {
      expect(player.resources).toEqual(first.resources);
      expect({ ...player.hero, x: 0, y: 0 }).toEqual({ ...first.hero, x: 0, y: 0 });
    }
    const towns = (map.objects ?? []).filter((object) => object.type === "town");
    expect(towns.map((town) => town.owner).toSorted()).toEqual([0, 1, 2]);
    for (const town of towns) {
      expect(town.buildings).toEqual(["tavern", "fort", "militia-yard"]);
    }

    const objects = map.objects ?? [];
    expect(objects.filter((object) => object.type === "pile")).toHaveLength(9);
    expect(objects.filter((object) => object.type === "guard")).toHaveLength(3);
    for (const kind of ["gold-mine", "sawmill", "ore-pit"]) {
      expect(
        objects.filter((object) => object.type === "mine" && object.kind === kind),
      ).toHaveLength(3);
    }
    expect(
      objects
        .filter((object) => object.type === "guard")
        .map((guard) => ({
          creature: guard.creature,
          count: guard.count,
        })),
    ).toEqual(Array.from({ length: 3 }, () => ({ creature: "armsman", count: 8 })));
    expect(objects).toContainEqual({ type: "mine", x: CENTER, y: CENTER, kind: "gem-pond" });

    for (const [playerIndex] of map.players.entries()) {
      const packageForPlayer = HOME_PACKAGES[playerIndex];
      if (packageForPlayer === undefined) throw new Error("Нет домашнего набора");
      for (const homeObject of packageForPlayer) {
        const object = objects.find(({ x, y }) => x === homeObject.x && y === homeObject.y);
        if (object === undefined) throw new Error("Не найден домашний объект");
        expect(object).toMatchObject(
          homeObject.type === "pile"
            ? {
                type: "pile",
                resource: homeObject.item,
                amount: homeObject.amount,
              }
            : { type: "mine", kind: homeObject.item },
        );
      }
    }

    // Южные стартовые зоны и центральные объекты зеркальны относительно вертикальной оси.
    for (const object of objects.filter((item) => item.y >= 12)) {
      expect(objects).toContainEqual({
        ...object,
        x: SIZE - 1 - object.x,
        ...(object.type === "town"
          ? { owner: object.owner === 1 ? 2 : object.owner === 2 ? 1 : object.owner }
          : {}),
      });
    }
  });

  it("каждый игрок подходит к своему створу; после боя все трое достигают центральной шахты", () => {
    const map = loadRivalsMap("three-approaches");
    const created = createGame(map, 1, loadDefaults());
    if (!created.ok) throw new Error(JSON.stringify(created.errors));
    const mine = created.state.objects.find(
      (object) => object.type === "mine" && object.kind === "gem-pond",
    );
    if (mine === undefined) throw new Error("Нет центрального самоцветного пруда");
    const guardCosts: number[] = [];
    const townCosts: number[] = [];
    const homeCosts: number[][] = [];

    for (const [owner, hero] of created.state.heroes.entries()) {
      const position = GUARD_POSITIONS[owner];
      if (position === undefined) throw new Error("Нет центрального створа");
      const guard = created.state.objects.find(
        (object) => object.type === "guard" && object.x === position.x && object.y === position.y,
      );
      if (guard === undefined) throw new Error("Нет охраны у створа");
      const approach = findPath(created.state, hero.id, guard);
      expect(approach.found).toBe(true);
      if (!approach.found) throw new Error("Створ недостижим");
      guardCosts.push(approach.cost);
      expect(findPath(created.state, hero.id, mine).found).toBe(false);

      const town = created.state.objects.find(
        (object) => object.type === "town" && object.owner === hero.owner,
      );
      if (town === undefined) throw new Error("Нет своего города");
      const townPath = findPath(created.state, hero.id, town);
      expect(townPath.found).toBe(true);
      if (!townPath.found) throw new Error("Свой город недостижим");
      townCosts.push(townPath.cost);

      const homeCostsForPlayer: number[] = [];
      const afterOwnGuard = {
        ...created.state,
        objects: created.state.objects.filter((object) => object.id !== guard.id),
      };
      expect(findPath(afterOwnGuard, hero.id, mine).found).toBe(true);
      for (const homeObject of HOME_PACKAGES[owner] ?? []) {
        const target = created.state.objects.find(
          (object) => object.x === homeObject.x && object.y === homeObject.y,
        );
        if (target === undefined) throw new Error("Нет домашнего объекта");
        const path = findPath(created.state, hero.id, target);
        expect(path.found).toBe(true);
        if (!path.found) throw new Error("Домашний объект недостижим");
        homeCostsForPlayer.push(path.cost);
      }
      homeCosts.push(homeCostsForPlayer);
    }
    expect(townCosts[1]).toBe(townCosts[2]);
    expect(townCosts[0]).toBe(townCosts[1]);
    expect(homeCosts[1]).toEqual(homeCosts[2]);
    expect(homeCosts[0]).toEqual(homeCosts[1]);
    expect(guardCosts[1]).toBe(guardCosts[2]);
    expect(Math.max(...guardCosts) - Math.min(...guardCosts)).toBeLessThanOrEqual(100);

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
    const map = loadRivalsMap("three-approaches");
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
