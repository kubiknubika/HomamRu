import { TERRAIN_OBSTACLE, TERRAIN_ROAD, TERRAIN_ROUGH } from "@homamru/core";
import { TILE } from "./geometry.ts";

export const LAND_COLOR = 0x526f43;
export const OBSTACLE_COLOR = 0x4a514d;
/** Сдержанный сланцевый тон: туман читается, но не сливается с чёрным фоном. */
export const UNKNOWN_COLOR = 0x3d4b58;
/** Набор небольших оригинальных вариантов скрывает повтор текстуры между клетками. */
export const TERRAIN_VARIANT_COUNT = 24;
export const TERRAIN_KINDS = ["land", "obstacle", "road", "rough", "unknown"] as const;
export type TerrainTileKind = (typeof TERRAIN_KINDS)[number];
export const TERRAIN_TILE_COUNT = TERRAIN_VARIANT_COUNT * TERRAIN_KINDS.length;
/** Степень двойки по ширине атласа держит текстуру компактной на мобильных GPU. */
export const TERRAIN_ATLAS_COLUMNS = 32;
export const TERRAIN_ATLAS_ROWS = Math.ceil(TERRAIN_TILE_COUNT / TERRAIN_ATLAS_COLUMNS);

export function terrainAtlasOrigin(tile: number): { x: number; y: number } {
  return {
    x: (tile % TERRAIN_ATLAS_COLUMNS) * TILE,
    y: Math.floor(tile / TERRAIN_ATLAS_COLUMNS) * TILE,
  };
}

export const TERRAIN_TEXTURE = "stub-terrain";
/** У каждой местности свой блок из шестнадцати плиток. */
export const LAND_TILE = 0;
export const OBSTACLE_TILE = LAND_TILE + TERRAIN_VARIANT_COUNT;
export const ROAD_TILE = TERRAIN_VARIANT_COUNT * 2;
export const ROUGH_TILE = TERRAIN_VARIANT_COUNT * 3;
export const UNKNOWN_TILE = TERRAIN_VARIANT_COUNT * 4;

/** Визуальная вариация клетки — детерминирована координатами, не меняет правила карты. */
export function terrainTileIndex(symbol: string, x: number, y: number): number {
  let hash = (Math.imul(x + 1, 0x45d9f3b) ^ Math.imul(y + 1, 0x27d4eb2d)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  const variant = hash % TERRAIN_VARIANT_COUNT;
  const terrainBase =
    symbol === TERRAIN_OBSTACLE
      ? OBSTACLE_TILE
      : symbol === TERRAIN_ROAD
        ? ROAD_TILE
        : symbol === TERRAIN_ROUGH
          ? ROUGH_TILE
          : symbol === "?"
            ? UNKNOWN_TILE
            : LAND_TILE;
  return terrainBase + variant;
}

/** Световой центр в атласе меняется по варианту, оставаясь внутри исходной клетки. */
export function terrainLightOrigin(variant: number): { x: number; y: number } {
  const stableVariant =
    ((variant % TERRAIN_VARIANT_COUNT) + TERRAIN_VARIANT_COUNT) % TERRAIN_VARIANT_COUNT;
  return {
    x: TILE * (0.16 + (stableVariant % 6) * 0.136),
    y: TILE * (0.2 + Math.floor(stableVariant / 6) * 0.2),
  };
}
