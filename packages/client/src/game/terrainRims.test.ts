import type * as Phaser from "phaser";
import { describe, expect, it } from "vitest";
import { TILE } from "./geometry.ts";
import { drawTerrainRims, terrainEdgeGrassStrokes, terrainRimSegments } from "./terrainRims.ts";

describe("мягкие переходы земли в скалы", () => {
  it("выводит только четыре внешние грани одиночной скалы", () => {
    expect(terrainRimSegments(["...", ".#.", "..."])).toEqual([
      { x: 1, y: 1, side: "north" },
      { x: 1, y: 1, side: "east" },
      { x: 1, y: 1, side: "south" },
      { x: 1, y: 1, side: "west" },
    ]);
  });

  it("считает дорогу и трудную местность проходимыми границами скалы", () => {
    expect(terrainRimSegments([".=.", "~#=", "..."])).toEqual([
      { x: 1, y: 1, side: "north" },
      { x: 1, y: 1, side: "east" },
      { x: 1, y: 1, side: "south" },
      { x: 1, y: 1, side: "west" },
    ]);
  });

  it("не рисует внутренние швы между соседними скалами", () => {
    expect(terrainRimSegments(["....", "##..", "...."])).toEqual([
      { x: 0, y: 1, side: "north" },
      { x: 0, y: 1, side: "south" },
      { x: 1, y: 1, side: "north" },
      { x: 1, y: 1, side: "east" },
      { x: 1, y: 1, side: "south" },
    ]);
  });

  it("располагает постоянные травинки на стороне земли, а не меняет клетку скалы", () => {
    const north = { x: 1, y: 1, side: "north" } as const;
    const strokes = terrainEdgeGrassStrokes(north);
    expect(strokes).toHaveLength(8);
    expect(terrainEdgeGrassStrokes(north)).toEqual(strokes);
    expect(strokes.every((stroke) => stroke.x1 >= TILE && stroke.x1 <= TILE * 2)).toBe(true);
    expect(strokes.every((stroke) => stroke.y1 < TILE && stroke.y2 < TILE)).toBe(true);
    expect(strokes.some((stroke) => stroke.tone === "dark")).toBe(true);
    expect(strokes.some((stroke) => stroke.tone === "light")).toBe(true);
  });

  it("рисует тонкую фаску и естественные травинки одним декоративным слоем", () => {
    const styles: Array<[number, number, number]> = [];
    const starts: Array<[number, number]> = [];
    let depth = 0;
    let moves = 0;
    let lines = 0;
    let strokes = 0;
    const graphics = {
      setDepth: (value: number) => {
        depth = value;
        return graphics;
      },
      lineStyle: (width: number, color: number, alpha: number) => {
        styles.push([width, color, alpha]);
      },
      beginPath: () => undefined,
      moveTo: (x: number, y: number) => {
        moves += 1;
        starts.push([x, y]);
      },
      lineTo: () => {
        lines += 1;
      },
      strokePath: () => {
        strokes += 1;
      },
    } as unknown as Phaser.GameObjects.Graphics;
    const scene = { add: { graphics: () => graphics } } as unknown as Phaser.Scene;

    expect(drawTerrainRims(scene, ["...", ".#.", "..."])).toBe(graphics);
    expect(depth).toBe(0.18);
    expect(styles).toEqual([
      [15, 0x68784f, 0.08],
      [8, 0x9aa474, 0.06],
      [1.8, 0x101914, 0.19],
      [0.75, 0xe0d0a0, 0.12],
      [0.85, 0x344a2d, 0.32],
      [0.85, 0xb2a264, 0.24],
    ]);
    expect(starts.slice(0, 4)).toEqual([
      [TILE + 5, TILE - 7],
      [TILE * 2 + 7, TILE + 5],
      [TILE + 5, TILE * 2 + 7],
      [TILE - 7, TILE + 5],
    ]);
    expect(moves).toBe(48);
    expect(lines).toBe(48);
    expect(strokes).toBe(6);
  });

  it("не обводит край карты и не меняет описание местности", () => {
    const terrain = ["##", "##"];
    const before = [...terrain];
    expect(terrainRimSegments(terrain)).toEqual([]);
    expect(terrain).toEqual(before);
  });
});
