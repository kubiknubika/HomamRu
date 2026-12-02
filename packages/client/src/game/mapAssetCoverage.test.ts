/** Соответствие набора идентификаторам стартовой карты без чтения самих PNG. */
import { describe, expect, it } from "vitest";
import { assetEntries, assetKey, objectAsset } from "./mapAssets.ts";
import { startGame } from "./maps.ts";

const startingFiles = [
  "terrain/land.png",
  "terrain/obstacle.png",
  "heroes/ratibor.png",
  "towns/castle.png",
  "guards/boar.png",
  "guards/sharpshooter.png",
  "guards/mummy.png",
  "guards/nomad.png",
  "guards/halfling.png",
  "mines/gold-mine.png",
  "mines/sawmill.png",
  "mines/ore-pit.png",
  "piles/gold.png",
  "piles/wood.png",
  "piles/ore.png",
];

describe("визуальный срез первой карты", () => {
  it("начальные герои используют свой идентификатор, цвета владельцев не в файле", () => {
    const state = startGame(0);
    const keys = new Set(assetEntries(startingFiles).map((entry) => entry.key));
    expect(state.heroes.map((hero) => [hero.kind, hero.owner])).toEqual([
      ["ratibor", 0],
      ["ratibor", 1],
    ]);
    expect(state.heroes.every((hero) => keys.has(assetKey("heroes", hero.kind)))).toBe(true);
  });

  it("основные ресурсы, шахты, города и типы охраны выбираются раздельно; редкие ресурсы не подменяются", () => {
    const state = startGame(0);
    const keys = new Set(assetEntries(startingFiles).map((entry) => entry.key));
    const mapKeys = new Set(state.objects.map(objectAsset));
    for (const entry of assetEntries(
      startingFiles.filter((path) => !path.startsWith("terrain/") && !path.startsWith("heroes/")),
    )) {
      expect(mapKeys.has(entry.key)).toBe(true);
    }
    expect(mapKeys.has(assetKey("piles", "sulfur"))).toBe(true);
    expect(keys.has(assetKey("piles", "sulfur"))).toBe(false);
    expect(keys.has(assetKey("guards", "wolf"))).toBe(false);
  });
});
