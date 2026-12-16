// Геометрия проверяется отдельно от результатов партий ИИ.
import { createGame, findPath, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function reachableCells(
  terrain: readonly string[],
  start: { readonly x: number; readonly y: number },
  blockGuardZone = false,
): Set<string> {
  const height = terrain.length;
  const width = terrain[0]?.length ?? 0;
  const land = (x: number, y: number) =>
    x >= 0 &&
    y >= 0 &&
    x < width &&
    y < height &&
    terrain[y]?.[x] === "." &&
    !(blockGuardZone && Math.abs(x - 16) <= 1 && Math.abs(y - 16) <= 1);
  const seen = new Set<string>();
  const queue: { x: number; y: number }[] = [];
  if (land(start.x, start.y)) {
    seen.add(cellKey(start.x, start.y));
    queue.push(start);
  }
  for (const { x, y } of queue) {
    for (const [dx, dy] of [
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
      [0, -1],
      [1, -1],
    ] as const) {
      const nextX = x + dx;
      const nextY = y + dy;
      const next = cellKey(nextX, nextY);
      if (!land(nextX, nextY) || seen.has(next)) continue;
      if (dx !== 0 && dy !== 0 && !land(nextX, y) && !land(x, nextY)) continue;
      seen.add(next);
      queue.push({ x: nextX, y: nextY });
    }
  }
  return seen;
}

describe("пробные карты на нескольких игроков", () => {
  it.each([
    ["three-frontiers", 3],
    ["four-outposts", 4],
  ] as const)("%s: одинаковый старт и доступная карта", (id, count) => {
    const map = loadRivalsMap(id);
    expect(map.players).toHaveLength(count);
    expect(map.players.map((player) => player.kind ?? "human")).toEqual([
      "human",
      ...Array(count - 1).fill("computer"),
    ]);
    expect(map.daysLimit).toBe(120);
    expect(map.terrain).toEqual(Array(31).fill(".".repeat(31)));
    const first = map.players[0];
    if (first === undefined) throw new Error("Нет стартов");
    for (const player of map.players) {
      expect(player.resources).toEqual(first.resources);
      expect({ ...player.hero, x: 0, y: 0 }).toEqual({ ...first.hero, x: 0, y: 0 });
    }
    const towns = (map.objects ?? []).filter((object) => object.type === "town");
    expect(towns.map((town) => town.owner).toSorted()).toEqual(
      Array.from({ length: count }, (_, i) => i),
    );
    for (const town of towns) {
      expect(town.buildings).toEqual(["tavern", "fort", "militia-yard"]);
    }
    const objects = map.objects ?? [];
    expect(objects.filter((object) => object.type === "pile")).toHaveLength(count * 3);
    for (const kind of ["gold-mine", "sawmill", "ore-pit"]) {
      expect(
        objects.filter((object) => object.type === "mine" && object.kind === kind),
      ).toHaveLength(count);
    }
    expect(createGame(map, 1, loadDefaults()).ok).toBe(true);
  });

  it("четыре врата: центральный проход — единственная связь между четырьмя зонами", () => {
    const map = loadRivalsMap("four-gates");
    const width = 33;
    const center = 16;
    expect(map.terrain).toHaveLength(width);
    expect(map.terrain.every((row) => row.length === width)).toBe(true);
    expect(map.players).toHaveLength(4);
    expect(map.daysLimit).toBe(120);

    for (let y = 0; y < width; y += 1) {
      for (let x = 0; x < width; x += 1) {
        expect(map.terrain[y]?.[x]).toBe(map.terrain[x]?.[width - 1 - y]);
      }
      expect(map.terrain[y]?.[center]).toBe(Math.abs(y - center) <= 1 ? "." : "#");
      expect(map.terrain[center]?.[y]).toBe(Math.abs(y - center) <= 1 ? "." : "#");
    }
    for (let y = center - 1; y <= center + 1; y += 1) {
      expect(map.terrain[y]?.slice(center - 1, center + 2)).toBe("...");
    }

    const first = map.players[0];
    if (first === undefined) throw new Error("Нет стартов");
    expect(map.players.map((player) => player.kind ?? "human")).toEqual([
      "human",
      "computer",
      "computer",
      "computer",
    ]);
    for (const [index, player] of map.players.entries()) {
      const next = map.players[(index + 1) % 4];
      expect(player.resources).toEqual(first.resources);
      expect({ ...player.hero, x: 0, y: 0 }).toEqual({ ...first.hero, x: 0, y: 0 });
      expect(next?.hero).toEqual({
        ...player.hero,
        x: width - 1 - player.hero.y,
        y: player.hero.x,
      });
    }

    const startPositions = map.players.map((player) => player.hero);
    const initialPosition = startPositions[0];
    if (initialPosition === undefined) throw new Error("Нет стартовой позиции");
    const allLand = map.terrain
      .join("")
      .split("")
      .filter((cell) => cell === ".").length;
    expect(reachableCells(map.terrain, initialPosition).size).toBe(allLand);
    for (const [index, start] of startPositions.entries()) {
      for (const [otherIndex, target] of startPositions.entries()) {
        if (index === otherIndex) continue;
        const reached = reachableCells(map.terrain, start);
        expect(reached.has(`${target.x},${target.y}`)).toBe(true);
        expect(reachableCells(map.terrain, start, true).has(`${target.x},${target.y}`)).toBe(false);
      }
    }

    const objects = map.objects ?? [];
    for (const object of objects) {
      expect(objects).toContainEqual({
        ...object,
        x: width - 1 - object.y,
        y: object.x,
        ...(object.type === "town" ? { owner: (object.owner + 1) % 4 } : {}),
      });
    }
    expect(
      objects
        .filter((object) => object.type === "town")
        .map((town) => town.owner)
        .toSorted(),
    ).toEqual([0, 1, 2, 3]);
    for (const town of objects.filter((object) => object.type === "town")) {
      expect(town.buildings).toEqual(["tavern", "fort", "militia-yard"]);
    }
    for (const kind of ["gold-mine", "sawmill", "ore-pit"]) {
      expect(
        objects.filter((object) => object.type === "mine" && object.kind === kind),
      ).toHaveLength(4);
    }
    expect(
      objects.filter(
        (object) =>
          object.type === "guard" &&
          object.x === center &&
          object.y === center &&
          object.creature === "armsman" &&
          object.count === 10,
      ),
    ).toHaveLength(1);
    const gatePiles = objects.filter(
      (object) => object.type === "pile" && object.resource === "gold" && object.amount === 700,
    );
    expect(gatePiles.map(({ x, y }) => `${x},${y}`).toSorted()).toEqual(
      ["14,14", "18,14", "18,18", "14,18"].toSorted(),
    );

    const created = createGame(map, 1, loadDefaults());
    if (!created.ok) throw new Error(JSON.stringify(created.errors));
    const gatePilesByPlayer = [
      { x: 14, y: 14 },
      { x: 18, y: 14 },
      { x: 18, y: 18 },
      { x: 14, y: 18 },
    ];
    for (const hero of created.state.heroes) {
      const enemyTown = created.state.objects.find(
        (object) => object.type === "town" && object.owner === (hero.owner + 1) % 4,
      );
      if (enemyTown === undefined) throw new Error("Нет следующего города");
      expect(findPath(created.state, hero.id, enemyTown).found).toBe(false);
      const gatePile = gatePilesByPlayer[hero.owner];
      if (gatePile === undefined) throw new Error("Нет воротной кучки");
      expect(findPath(created.state, hero.id, gatePile).found).toBe(true);
      const cleared = {
        ...created.state,
        heroes: created.state.heroes.filter((other) => other.id === hero.id),
        objects: created.state.objects.filter((object) => object.type !== "guard"),
      };
      expect(findPath(cleared, hero.id, enemyTown).found).toBe(true);
    }
  });

  it("четыре врата: компьютерные партии завершаются без ошибок", () => {
    const map = loadRivalsMap("four-gates");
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

  it("четыре заставы точно переходят друг в друга поворотом на 90 градусов", () => {
    const map = loadRivalsMap("four-outposts");
    for (const [index, player] of map.players.entries()) {
      const next = map.players[(index + 1) % 4];
      expect(next?.hero).toEqual({ ...player.hero, x: 30 - player.hero.y, y: player.hero.x });
    }
    const objects = map.objects ?? [];
    for (const object of objects) {
      expect(objects).toContainEqual({
        ...object,
        x: 30 - object.y,
        y: object.x,
        ...(object.type === "town" ? { owner: (object.owner + 1) % 4 } : {}),
      });
    }
  });

  it("три рубежа: две южные стороны зеркальны, северная не обязана быть симметрична", () => {
    const map = loadRivalsMap("three-frontiers");
    const left = map.players[1];
    const right = map.players[2];
    if (left === undefined || right === undefined) throw new Error("Нет южных сторон");
    expect(right.hero).toEqual({ ...left.hero, x: 30 - left.hero.x });
    const objects = map.objects ?? [];
    for (const object of objects.filter((item) => item.y >= 20)) {
      expect(objects).toContainEqual({
        ...object,
        x: 30 - object.x,
        ...(object.type === "town" ? { owner: object.owner === 1 ? 2 : 1 } : {}),
      });
    }
  });
});
