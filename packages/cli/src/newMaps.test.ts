// Новые карты: равные стартовые возможности и воспроизводимые партии, не утверждение о балансе ИИ.
import { createGame, findPath, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const MAPS = ["two-passes", "open-valley", "long-detour", "three-trails"] as const;

describe("новые карты соперников", () => {
  it("three-trails: три разных прохода ведут к центральной самоцветной шахте", () => {
    const map = loadRivalsMap("three-trails");
    expect(map.terrain).toHaveLength(33);
    for (const row of [6, 16, 26]) {
      expect(map.terrain[row]?.slice(14, 19)).toBe(".....");
    }
    expect(map.objects).toContainEqual({ type: "mine", x: 16, y: 16, kind: "gem-pond" });
    expect(
      map.objects?.filter((object) => object.type === "guard" && object.creature === "enchanter"),
    ).toHaveLength(2);
  });

  it.each(MAPS)("%s: обе стороны и объекты симметричны, местность связана", (id) => {
    const map = loadRivalsMap(id);
    const height = map.terrain.length;
    const width = map.terrain[0]?.length ?? 0;
    const [first, second] = map.players;
    if (first === undefined || second === undefined) throw new Error("Нужны два игрока");
    expect(first.kind ?? "human").toBe("human");
    expect(second.kind).toBe("computer");
    expect(map.daysLimit).toBe(120);
    expect(first.resources).toEqual(second.resources);
    expect(second.hero).toEqual({
      ...first.hero,
      x: width - 1 - first.hero.x,
      y: height - 1 - first.hero.y,
    });

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        expect(map.terrain[y]?.[x]).toBe(map.terrain[height - 1 - y]?.[width - 1 - x]);
      }
    }
    const objects = map.objects ?? [];
    for (const object of objects) {
      expect(objects).toContainEqual({
        ...object,
        x: width - 1 - object.x,
        y: height - 1 - object.y,
        ...(object.type === "town" ? { owner: 1 - object.owner } : {}),
      });
    }
    const towns = objects.filter((object) => object.type === "town");
    expect(towns.map((town) => town.owner).toSorted()).toEqual([0, 1]);

    // Связность только местности: объекты и охранники могут временно закрывать проходы.
    const seen = new Set([`${first.hero.x},${first.hero.y}`]);
    const queue: [number, number][] = [[first.hero.x, first.hero.y]];
    for (const [x, y] of queue) {
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nextX = x + dx;
        const nextY = y + dy;
        const key = `${nextX},${nextY}`;
        if (map.terrain[nextY]?.[nextX] === "." && !seen.has(key)) {
          seen.add(key);
          queue.push([nextX, nextY]);
        }
      }
    }
    expect(seen.size).toBe(
      map.terrain
        .join("")
        .split("")
        .filter((cell) => cell === ".").length,
    );

    const created = createGame(map, 1, loadDefaults());
    if (!created.ok) throw new Error("Карта не загрузилась");
    // Проверяем маршрут после удаления охраны: это не заменяет проверку реальных партий.
    for (const hero of created.state.heroes) {
      const enemyTown = created.state.objects.find(
        (object) => object.type === "town" && object.owner !== hero.owner,
      );
      if (enemyTown === undefined) throw new Error("Нет города соперника");
      const cleared = {
        ...created.state,
        heroes: created.state.heroes.filter((other) => other.id === hero.id),
        objects: created.state.objects.filter((object) => object.type !== "guard"),
      };
      expect(findPath(cleared, hero.id, enemyTown).found).toBe(true);
    }
  });

  it.each(MAPS)(
    "%s: две партии компьютеров проходят без ошибок",
    (id) => {
      const map = loadRivalsMap(id);
      const content = loadDefaults();
      for (const seed of [1, 2]) {
        const created = createGame(map, seed, content);
        if (!created.ok) throw new Error("Карта не загрузилась");
        const game = playComputerGame(created.state, 120);
        expect(game.problems).toEqual([]);
        expect(game.state.outcome).toBe("victory");
        expect(game.state.winner).not.toBeNull();
      }
    },
    30_000,
  );
});
