import { describe, expect, it } from "vitest";
import { TILE } from "./geometry.ts";
import { drawTerrainFogEdges, terrainFogEdges } from "./terrainFog.ts";
import { UNKNOWN_COLOR } from "./terrainTiles.ts";

describe("мягкие края тумана карты", () => {
  it("создаёт переход к неизвестной земле только на видимых границах", () => {
    expect(
      terrainFogEdges(
        ["???", "?.?", "???"],
        [
          [false, false, false],
          [false, true, false],
          [false, false, false],
        ],
      ),
    ).toEqual([
      { x: 1, y: 1, side: "north", kind: "unknown" },
      { x: 1, y: 1, side: "east", kind: "unknown" },
      { x: 1, y: 1, side: "south", kind: "unknown" },
      { x: 1, y: 1, side: "west", kind: "unknown" },
    ]);
  });

  it("приглушает край у разведанной, но сейчас невидимой местности", () => {
    const terrain = ["...", "...", "..."];
    const visible = [
      [false, false, false],
      [false, true, false],
      [false, false, false],
    ];
    expect(terrainFogEdges(terrain, visible).map(({ side, kind }) => [side, kind])).toEqual([
      ["north", "remembered"],
      ["east", "remembered"],
      ["south", "remembered"],
      ["west", "remembered"],
    ]);
  });

  it("не добавляет швы на видимых клетках или по краю мира", () => {
    expect(
      terrainFogEdges(
        ["..", ".."],
        [
          [true, true],
          [true, true],
        ],
      ),
    ).toEqual([]);
    expect(terrainFogEdges(["."], [[true]])).toEqual([]);
  });

  it("рисует градиенты внутрь видимой земли, а не поверх неизвестных клеток", () => {
    const fills: Array<{
      colors: readonly number[];
      rect: readonly number[];
      alphas: readonly number[];
    }> = [];
    let colors: readonly number[] = [];
    let alphas: readonly number[] = [];
    const graphics = {
      fillGradientStyle: (
        topLeft: number,
        topRight: number,
        bottomLeft: number,
        bottomRight: number,
        topLeftAlpha?: number,
        topRightAlpha?: number,
        bottomLeftAlpha?: number,
        bottomRightAlpha?: number,
      ) => {
        colors = [topLeft, topRight, bottomLeft, bottomRight];
        alphas = [
          topLeftAlpha ?? 1,
          topRightAlpha ?? 1,
          bottomLeftAlpha ?? 1,
          bottomRightAlpha ?? 1,
        ];
        return graphics;
      },
      fillRect: (x: number, y: number, width: number, height: number) => {
        fills.push({ colors, rect: [x, y, width, height], alphas });
        return graphics;
      },
    } as unknown as Parameters<typeof drawTerrainFogEdges>[0];

    drawTerrainFogEdges(graphics, [
      { x: 1, y: 2, side: "north", kind: "unknown" },
      { x: 0, y: 0, side: "east", kind: "remembered" },
    ]);

    expect(fills).toEqual([
      {
        colors: [UNKNOWN_COLOR, UNKNOWN_COLOR, UNKNOWN_COLOR, UNKNOWN_COLOR],
        rect: [TILE, TILE * 2, TILE, TILE * 0.22],
        alphas: [0.92, 0.92, 0, 0],
      },
      {
        colors: [0x111820, 0x111820, 0x111820, 0x111820],
        rect: [TILE - TILE * 0.22, 0, TILE * 0.22, TILE],
        alphas: [0, 0.3, 0, 0.3],
      },
    ]);
  });
});
