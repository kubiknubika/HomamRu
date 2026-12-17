import { isPassableTerrain, TERRAIN_OBSTACLE } from "@homamru/core";
import type * as Phaser from "phaser";
import { TILE } from "./geometry.ts";

type TerrainRimSide = "north" | "east" | "south" | "west";
type GrassTone = "dark" | "light";

export interface TerrainRimSegment {
  readonly x: number;
  readonly y: number;
  readonly side: TerrainRimSide;
}

export interface TerrainEdgeGrassStroke {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly tone: GrassTone;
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

/** Небольшие детерминированные травинки ломают прямую кромку без изменения клетки. */
export function terrainEdgeGrassStrokes(segment: TerrainRimSegment): TerrainEdgeGrassStroke[] {
  const sideIndex = { north: 0, east: 1, south: 2, west: 3 }[segment.side];
  let seed =
    (Math.imul(segment.x + 1, 0x45d9f3b) ^
      Math.imul(segment.y + 1, 0x27d4eb2d) ^
      Math.imul(sideIndex + 1, 0x165667b1)) >>>
    0;
  const next = () => {
    seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0;
    return seed / 4294967296;
  };
  const strokes: TerrainEdgeGrassStroke[] = [];
  const horizontal = segment.side === "north" || segment.side === "south";
  const edgeX = segment.x * TILE;
  const edgeY = segment.y * TILE;
  const normalX = segment.side === "east" ? 1 : segment.side === "west" ? -1 : 0;
  const normalY = segment.side === "south" ? 1 : segment.side === "north" ? -1 : 0;

  for (let blade = 0; blade < 8; blade += 1) {
    const along = 8 + next() * (TILE - 16);
    const baseOffset = 2 + next() * 4;
    const length = 2.5 + next() * 3.5;
    const lean = (next() - 0.5) * 4;
    const x1 = horizontal
      ? edgeX + along
      : edgeX + (segment.side === "east" ? TILE : 0) + normalX * baseOffset;
    const y1 = horizontal
      ? edgeY + (segment.side === "south" ? TILE : 0) + normalY * baseOffset
      : edgeY + along;
    strokes.push({
      x1,
      y1,
      x2: x1 + normalX * length + (horizontal ? lean : 0),
      y2: y1 + normalY * length + (horizontal ? 0 : lean),
      tone: blade % 3 === 0 ? "light" : "dark",
    });
  }
  return strokes;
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

/** Тонкие цветовые полосы и отдельные травинки смягчают грань между землёй и камнем. */
export function drawTerrainRims(
  scene: Phaser.Scene,
  terrain: readonly string[],
): Phaser.GameObjects.Graphics {
  const graphics = scene.add.graphics().setDepth(0.18);
  const segments = terrainRimSegments(terrain);
  for (const [color, alpha, width, inset, depth] of [
    [0x68784f, 0.08, 15, 5, -7],
    [0x9aa474, 0.06, 8, 7, -4],
    [0x101914, 0.19, 1.8, 9, 1.5],
    [0xe0d0a0, 0.12, 0.75, 9, 5.5],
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

  const grassStrokes = segments.flatMap(terrainEdgeGrassStrokes);
  for (const [tone, color, alpha] of [
    ["dark", 0x344a2d, 0.32],
    ["light", 0xb2a264, 0.24],
  ] as const) {
    graphics.lineStyle(0.85, color, alpha);
    graphics.beginPath();
    for (const stroke of grassStrokes) {
      if (stroke.tone !== tone) continue;
      graphics.moveTo(stroke.x1, stroke.y1);
      graphics.lineTo(stroke.x2, stroke.y2);
    }
    graphics.strokePath();
  }
  return graphics;
}
