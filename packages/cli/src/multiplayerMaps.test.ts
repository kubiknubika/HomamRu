// Геометрия проверяется отдельно от результатов партий ИИ.
import { createGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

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
