import type * as Phaser from "phaser";
import { describe, expect, it } from "vitest";
import { TILE } from "./geometry.ts";
import { drawTerrainRims, terrainRimSegments } from "./terrainRims.ts";

describe("фаски границ скальных тайлов", () => {
  it("выводит четыре грани одиночной скалы, обращённые к земле", () => {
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

  it("не рисует внутренние швы между соприкасающимися скалами", () => {
    expect(terrainRimSegments(["....", "##..", "...."])).toEqual([
      { x: 0, y: 1, side: "north" },
      { x: 0, y: 1, side: "south" },
      { x: 1, y: 1, side: "north" },
      { x: 1, y: 1, side: "east" },
      { x: 1, y: 1, side: "south" },
    ]);
  });

  it("рисует травяную кайму и фаски одним Graphics-слоем нужной глубины", () => {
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
      [12, 0x68784f, 0.11],
      [6, 0x9aa474, 0.08],
      [2.4, 0x101914, 0.28],
      [0.9, 0xe0d0a0, 0.22],
    ]);
    expect(starts.slice(0, 4)).toEqual([
      [TILE + 5, TILE - 3.5],
      [TILE * 2 + 3.5, TILE + 5],
      [TILE + 5, TILE * 2 + 3.5],
      [TILE - 3.5, TILE + 5],
    ]);
    expect(moves).toBe(16);
    expect(lines).toBe(16);
    expect(strokes).toBe(4);
  });

  it("не обводит границы карты и не меняет исходное описание местности", () => {
    const terrain = ["##", "##"];
    const before = [...terrain];
    expect(terrainRimSegments(terrain)).toEqual([]);
    expect(terrain).toEqual(before);
  });
});
