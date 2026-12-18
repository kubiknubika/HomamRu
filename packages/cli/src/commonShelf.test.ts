// Два северных кармана через свои охраняемые ворота выходят в общую южную долину.
import { createGame, findPath, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const WIDTH = 33;
const HEIGHT = 29;

const GATES = [
  { x: 4, y: 14, owner: 0 },
  { x: 28, y: 14, owner: 1 },
] as const;

const VALLEY_MINES = [
  { x: 8, y: 20, kind: "gold-mine" },
  { x: 24, y: 20, kind: "gold-mine" },
  { x: 12, y: 23, kind: "sawmill" },
  { x: 20, y: 23, kind: "sawmill" },
  { x: 14, y: 26, kind: "ore-pit" },
  { x: 18, y: 26, kind: "ore-pit" },
] as const;

const HOME_PACKAGES = [
  [
    { x: 4, y: 5, type: "pile", item: "gold", amount: 800 },
    { x: 7, y: 10, type: "pile", item: "wood", amount: 6 },
    { x: 10, y: 5, type: "pile", item: "ore", amount: 6 },
    { x: 4, y: 10, type: "mine", item: "gold-mine" },
    { x: 10, y: 10, type: "mine", item: "sawmill" },
    { x: 7, y: 12, type: "mine", item: "ore-pit" },
  ],
  [
    { x: 28, y: 5, type: "pile", item: "gold", amount: 800 },
    { x: 25, y: 10, type: "pile", item: "wood", amount: 6 },
    { x: 22, y: 5, type: "pile", item: "ore", amount: 6 },
    { x: 28, y: 10, type: "mine", item: "gold-mine" },
    { x: 22, y: 10, type: "mine", item: "sawmill" },
    { x: 25, y: 12, type: "mine", item: "ore-pit" },
  ],
] as const;

describe("Общий уступ", () => {
  it("два равных кармана выходят в общую долину через зеркальные ворота", () => {
    const map = loadRivalsMap("common-shelf");
    expect(map.terrain).toHaveLength(HEIGHT);
    expect(map.terrain.every((row) => row.length === WIDTH)).toBe(true);
    expect(map.players).toHaveLength(2);
    expect(map.daysLimit).toBe(120);
    expect(map.players.map((player) => player.kind ?? "human")).toEqual(["human", "computer"]);

    const first = map.players[0];
    const second = map.players[1];
    if (first === undefined || second === undefined) throw new Error("Нет двух стартов");
    expect(first.hero).toMatchObject({ x: 7, y: 5 });
    expect(second.hero).toEqual({ ...first.hero, x: WIDTH - 1 - first.hero.x });
    expect(first.resources).toEqual(second.resources);
    expect({ ...second.hero, x: 0, y: 0 }).toEqual({ ...first.hero, x: 0, y: 0 });

    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        expect(map.terrain[y]?.[x]).toBe(map.terrain[y]?.[WIDTH - 1 - x]);
      }
    }
    for (let y = 0; y < 14; y += 1) {
      expect(map.terrain[y]?.slice(15, 18)).toBe("###");
    }
    for (let x = 0; x < WIDTH; x += 1) {
      expect(map.terrain[14]?.[x]).toBe(x === 4 || x === 28 ? "." : "#");
    }
    for (let y = 15; y < HEIGHT; y += 1) {
      expect(map.terrain[y]).toBe(".".repeat(WIDTH));
    }

    const objects = map.objects ?? [];
    for (const object of objects) {
      expect(objects).toContainEqual({
        ...object,
        x: WIDTH - 1 - object.x,
        ...(object.type === "town" ? { owner: 1 - object.owner } : {}),
      });
    }
    const towns = objects.filter((object) => object.type === "town");
    expect(towns.map((town) => town.owner).toSorted()).toEqual([0, 1]);
    expect(towns.every((town) => town.buildings?.join(",") === "tavern,fort,militia-yard")).toBe(
      true,
    );
    expect(objects.filter((object) => object.type === "pile")).toHaveLength(6);
    expect(objects.filter((object) => object.type === "guard")).toHaveLength(2);
    for (const kind of ["gold-mine", "sawmill", "ore-pit"]) {
      expect(
        objects.filter((object) => object.type === "mine" && object.kind === kind),
      ).toHaveLength(4);
    }

    for (const homePackage of HOME_PACKAGES) {
      for (const item of homePackage) {
        const object = objects.find(({ x, y }) => x === item.x && y === item.y);
        if (object === undefined) throw new Error("Нет домашнего объекта");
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
    }
    for (const mine of VALLEY_MINES) {
      expect(objects).toContainEqual({ type: "mine", ...mine });
    }
  });

  it("у каждого кармана свой охраняемый вход; после него доступны три ресурсные пары", () => {
    const map = loadRivalsMap("common-shelf");
    const created = createGame(map, 1, loadDefaults());
    if (!created.ok) throw new Error(JSON.stringify(created.errors));

    const nearCosts: number[] = [];
    const farCosts: number[] = [];
    for (const hero of created.state.heroes) {
      const ownGate = GATES.find((gate) => gate.owner === hero.owner);
      const farGate = GATES.find((gate) => gate.owner !== hero.owner);
      if (ownGate === undefined || farGate === undefined) throw new Error("Нет входа бухты");
      const ownGuard = created.state.objects.find(
        (object) => object.type === "guard" && object.x === ownGate.x && object.y === ownGate.y,
      );
      const farGuard = created.state.objects.find(
        (object) => object.type === "guard" && object.x === farGate.x && object.y === farGate.y,
      );
      if (ownGuard === undefined || farGuard === undefined) throw new Error("Нет охраны у входа");

      const near = findPath(created.state, hero.id, ownGuard);
      const farBefore = findPath(created.state, hero.id, farGuard);
      expect(near.found).toBe(true);
      expect(farBefore.found).toBe(false);
      if (!near.found) throw new Error("Свой вход недостижим");
      nearCosts.push(near.cost);

      expect(findPath(created.state, hero.id, { x: 16, y: 20 }).found).toBe(false);
      for (const mine of VALLEY_MINES) {
        expect(findPath(created.state, hero.id, mine).found).toBe(false);
      }

      const openedOwnGate = {
        ...created.state,
        objects: created.state.objects.filter((object) => object.id !== ownGuard.id),
      };
      const farAfter = findPath(openedOwnGate, hero.id, farGuard);
      expect(farAfter.found).toBe(true);
      if (!farAfter.found) throw new Error("Общая долина не соединена со вторыми воротами");
      farCosts.push(farAfter.cost);
      expect(farAfter.cost).toBeGreaterThan(near.cost);
      expect(findPath(openedOwnGate, hero.id, { x: 16, y: 20 }).found).toBe(true);

      for (const mine of VALLEY_MINES) {
        expect(findPath(openedOwnGate, hero.id, mine).found).toBe(true);
      }
    }
    expect(nearCosts[0]).toBe(nearCosts[1]);
    expect(farCosts[0]).toBe(farCosts[1]);
  });

  it("две компьютерные дымовые партии завершаются без ошибок", () => {
    const map = loadRivalsMap("common-shelf");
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
