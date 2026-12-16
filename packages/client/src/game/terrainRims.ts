import { isPassableTerrain, TERRAIN_OBSTACLE } from "@homamru/core";
import type * as Phaser from "phaser";
import { TILE } from "./geometry.ts";

type TerrainRimSide = "north" | "east" | "south" | "west";

export interface TerrainRimSegment {
  readonly x: number;
  readonly y: number;
  readonly side: TerrainRimSide;
}

/** Видимые грани скал на стыке с землёй; координаты и правила карты не меняются. */
export function terrainRimSegments(terrain: readonly string[]): TerrainRimSegment[] {
  const segments: TerrainRimSegment[] = [];
  const isLand = (x: number, y: number) => isPassableTerrain(terrain[y]?.[x] ?? "");

  for (let y = 0; y < terrain.length; y += 1) {
    const row = terrain[y] ?? "";
    for (let x = 0; x < row.length; x += 1) {
      if (row[x] !== TERRAIN_OBSTACLE) continue;
      if (isLand(x, y - 1)) segments.push({ x, y, side: "north" });
      if (isLand(x + 1, y)) segments.push({ x, y, side: "east" });
      if (isLand(x, y + 1)) segments.push({ x, y, side: "south" });
      if (isLand(x - 1, y)) segments.push({ x, y, side: "west" });
    }
  }
  return segments;
}

function edgePoints(
  segment: TerrainRimSegment,
  inset: number,
  depth: number,
): readonly [number, number, number, number] {
  const left = segment.x * TILE;
  const top = segment.y * TILE;
  switch (segment.side) {
    case "north":
      return [left + inset, top + depth, left + TILE - inset, top + depth];
    case "east":
      return [left + TILE - depth, top + inset, left + TILE - depth, top + TILE - inset];
    case "south":
      return [left + inset, top + TILE - depth, left + TILE - inset, top + TILE - depth];
    case "west":
      return [left + depth, top + inset, left + depth, top + TILE - inset];
  }
}

/** Добавляет мягкую травяную кайму перед исходными низкоконтрастными фасками скал. */
export function drawTerrainRims(
  scene: Phaser.Scene,
  terrain: readonly string[],
): Phaser.GameObjects.Graphics {
  const graphics = scene.add.graphics().setDepth(0.18);
  const segments = terrainRimSegments(terrain);
  for (const [color, alpha, width, inset, depth] of [
    [0x68784f, 0.11, 12, 5, -3.5],
    [0x9aa474, 0.08, 6, 7, -1.5],
    [0x101914, 0.28, 2.4, 9, 3.5],
    [0xe0d0a0, 0.22, 0.9, 9, 6.2],
  ] as const) {
    graphics.lineStyle(width, color, alpha);
    graphics.beginPath();
    for (const segment of segments) {
      const [startX, startY, endX, endY] = edgePoints(segment, inset, depth);
      graphics.moveTo(startX, startY);
      graphics.lineTo(endX, endY);
    }
    graphics.strokePath();
  }
  return graphics;
}
