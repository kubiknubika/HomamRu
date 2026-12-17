import { UNKNOWN_TERRAIN } from "@homamru/core";
import type * as Phaser from "phaser";
import { TILE } from "./geometry.ts";
import { UNKNOWN_COLOR } from "./terrainTiles.ts";

type TerrainFogEdgeSide = "north" | "east" | "south" | "west";
type TerrainFogEdgeKind = "unknown" | "remembered";

export interface TerrainFogEdge {
  readonly x: number;
  readonly y: number;
  readonly side: TerrainFogEdgeSide;
  readonly kind: TerrainFogEdgeKind;
}

const FOG_COLOR = 0x111820;
const EDGE_WIDTH = TILE * 0.22;
const UNKNOWN_EDGE_ALPHA = 0.92;
const REMEMBERED_EDGE_ALPHA = 0.3;

/** Только видимые клетки получают мягкий переход; неизвестный рельеф не рисуется. */
export function terrainFogEdges(
  terrain: readonly string[],
  visibleTerrain: readonly (readonly boolean[])[],
): TerrainFogEdge[] {
  const edges: TerrainFogEdge[] = [];
  const sides = [
    { dx: 0, dy: -1, side: "north" },
    { dx: 1, dy: 0, side: "east" },
    { dx: 0, dy: 1, side: "south" },
    { dx: -1, dy: 0, side: "west" },
  ] as const;

  for (let y = 0; y < terrain.length; y += 1) {
    const row = terrain[y] ?? "";
    for (let x = 0; x < row.length; x += 1) {
      if (row[x] === UNKNOWN_TERRAIN || visibleTerrain[y]?.[x] !== true) continue;
      for (const { dx, dy, side } of sides) {
        const neighbor = terrain[y + dy]?.[x + dx];
        const neighborVisible = visibleTerrain[y + dy]?.[x + dx] === true;
        if (neighbor === undefined || neighborVisible) continue;
        edges.push({
          x,
          y,
          side,
          kind: neighbor === UNKNOWN_TERRAIN ? "unknown" : "remembered",
        });
      }
    }
  }
  return edges;
}

/** Короткий градиент на стороне разведанной земли смягчает границу тумана без утечки карты. */
export function drawTerrainFogEdges(
  graphics: Phaser.GameObjects.Graphics,
  edges: readonly TerrainFogEdge[],
): void {
  for (const { x, y, side, kind } of edges) {
    const color = kind === "unknown" ? UNKNOWN_COLOR : FOG_COLOR;
    const alpha = kind === "unknown" ? UNKNOWN_EDGE_ALPHA : REMEMBERED_EDGE_ALPHA;
    const left = x * TILE;
    const top = y * TILE;
    switch (side) {
      case "north":
        graphics
          .fillGradientStyle(color, color, color, color, alpha, alpha, 0, 0)
          .fillRect(left, top, TILE, EDGE_WIDTH);
        break;
      case "east":
        graphics
          .fillGradientStyle(color, color, color, color, 0, alpha, 0, alpha)
          .fillRect(left + TILE - EDGE_WIDTH, top, EDGE_WIDTH, TILE);
        break;
      case "south":
        graphics
          .fillGradientStyle(color, color, color, color, 0, 0, alpha, alpha)
          .fillRect(left, top + TILE - EDGE_WIDTH, TILE, EDGE_WIDTH);
        break;
      case "west":
        graphics
          .fillGradientStyle(color, color, color, color, alpha, 0, alpha, 0)
          .fillRect(left, top, EDGE_WIDTH, TILE);
        break;
    }
  }
}
