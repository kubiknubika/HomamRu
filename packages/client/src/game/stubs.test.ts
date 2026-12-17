import { describe, expect, it } from "vitest";
import { TILE } from "./geometry.ts";
import {
  TERRAIN_ATLAS_COLUMNS,
  TERRAIN_ATLAS_ROWS,
  TERRAIN_TILE_COUNT,
  TERRAIN_VARIANT_COUNT,
  terrainAtlasOrigin,
  terrainLightOrigin,
  terrainTileIndex,
} from "./terrainTiles.ts";

describe("декоративные варианты местности", () => {
  it("выбирает вариант устойчиво по координатам", () => {
    expect(terrainTileIndex(".", 4, 7)).toBe(terrainTileIndex(".", 4, 7));
    expect(terrainTileIndex("#", 4, 7)).toBe(terrainTileIndex("#", 4, 7));
    expect(terrainTileIndex(".", 4, 7)).not.toBe(terrainTileIndex(".", 4, 8));
  });

  it("разнообразит землю и камень, не меняя их тип и проходимость", () => {
    const land = new Set<number>();
    const rock = new Set<number>();
    for (let y = 0; y < 12; y += 1) {
      for (let x = 0; x < 12; x += 1) {
        const ground = terrainTileIndex(".", x, y);
        const obstacle = terrainTileIndex("#", x, y);
        land.add(ground);
        rock.add(obstacle);
        expect(ground).toBeLessThan(TERRAIN_VARIANT_COUNT);
        expect(obstacle - ground).toBe(TERRAIN_VARIANT_COUNT);
      }
    }
    expect(land.size).toBe(TERRAIN_VARIANT_COUNT);
    expect(rock.size).toBe(TERRAIN_VARIANT_COUNT);
  });

  it("размещает каждый вид и вариант внутри атласа без наложения ячеек", () => {
    const origins = Array.from({ length: TERRAIN_TILE_COUNT }, (_, tile) =>
      terrainAtlasOrigin(tile),
    );
    expect(new Set(origins.map(({ x, y }) => `${x}:${y}`)).size).toBe(TERRAIN_TILE_COUNT);
    for (const origin of origins) {
      expect(origin.x).toBeGreaterThanOrEqual(0);
      expect(origin.y).toBeGreaterThanOrEqual(0);
      expect(origin.x + TILE).toBeLessThanOrEqual(TILE * TERRAIN_ATLAS_COLUMNS);
      expect(origin.y + TILE).toBeLessThanOrEqual(TILE * TERRAIN_ATLAS_ROWS);
    }
  });
  it("держит дороги и трудную местность в отдельных блоках атласа", () => {
    for (let y = 0; y < 12; y += 1) {
      for (let x = 0; x < 12; x += 1) {
        const plain = terrainTileIndex(".", x, y);
        expect(terrainTileIndex("#", x, y) - plain).toBe(TERRAIN_VARIANT_COUNT);
        expect(terrainTileIndex("=", x, y) - plain).toBe(TERRAIN_VARIANT_COUNT * 2);
        expect(terrainTileIndex("~", x, y) - plain).toBe(TERRAIN_VARIANT_COUNT * 3);
      }
    }
  });

  it("распределяет мягкий свет внутри всех вариантов и повторяет его для той же клетки", () => {
    const origins = Array.from({ length: TERRAIN_VARIANT_COUNT }, (_, variant) =>
      terrainLightOrigin(variant),
    );
    expect(new Set(origins.map(({ x, y }) => `${x}:${y}`)).size).toBe(TERRAIN_VARIANT_COUNT);
    for (const [variant, origin] of origins.entries()) {
      expect(origin.x).toBeGreaterThan(0);
      expect(origin.x).toBeLessThan(TILE);
      expect(origin.y).toBeGreaterThan(0);
      expect(origin.y).toBeLessThan(TILE);
      expect(terrainLightOrigin(variant + TERRAIN_VARIANT_COUNT)).toEqual(origin);
    }
  });
});
