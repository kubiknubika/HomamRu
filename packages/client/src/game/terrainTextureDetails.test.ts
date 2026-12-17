import { describe, expect, it } from "vitest";
import { TILE } from "./geometry.ts";
import { roadGravelMarks } from "./terrainTextureDetails.ts";
import { roughTerrainBushes, roughTerrainShade } from "./terrainTextureRough.ts";

describe("детали текстур местности", () => {
  it("смягчает край трудной местности детерминированной тенью", () => {
    const origin = { x: TILE * 2, y: TILE * 4 };
    const shade = roughTerrainShade(7, origin);

    expect(roughTerrainShade(7, origin)).toEqual(shade);
    expect(roughTerrainShade(31, origin)).toEqual(shade);
    expect(roughTerrainShade(8, origin)).not.toEqual(shade);
    expect(shade.x).toBeGreaterThanOrEqual(origin.x + TILE * 0.4);
    expect(shade.x).toBeLessThanOrEqual(origin.x + TILE * 0.59);
    expect(shade.y).toBeGreaterThanOrEqual(origin.y + TILE * 0.4);
    expect(shade.y).toBeLessThanOrEqual(origin.y + TILE * 0.65);
    expect(shade.innerRadius).toBeGreaterThan(0);
    expect(shade.outerRadius).toBeGreaterThan(shade.innerRadius);
  });

  it("распределяет более крупные детерминированные кусты внутри клетки", () => {
    const origin = { x: TILE * 2, y: TILE * 4 };
    const bushes = roughTerrainBushes(7, origin);

    expect(bushes).toHaveLength(5);
    expect(roughTerrainBushes(7, origin)).toEqual(bushes);
    expect(roughTerrainBushes(8, origin)).not.toEqual(bushes);
    expect(bushes.every((bush) => bush.x - bush.radius >= origin.x)).toBe(true);
    expect(bushes.every((bush) => bush.x + bush.radius <= origin.x + TILE)).toBe(true);
    expect(bushes.every((bush) => bush.y - bush.radius >= origin.y)).toBe(true);
    expect(bushes.every((bush) => bush.y + bush.radius <= origin.y + TILE)).toBe(true);
    expect(bushes.some((bush) => bush.tone === "deep")).toBe(true);
    expect(bushes.some((bush) => bush.tone === "moss")).toBe(true);
  });

  it("ставит редкие гальки вдоль изгиба детерминированной дороги", () => {
    const origin = { x: TILE * 2, y: TILE * 4 };
    const marks = roadGravelMarks(7, origin);

    expect(marks).toHaveLength(6);
    expect(roadGravelMarks(7, origin)).toEqual(marks);
    expect(marks.every((mark) => mark.x >= origin.x && mark.x <= origin.x + TILE)).toBe(true);
    expect(
      marks.every((mark) => mark.y >= origin.y + TILE * 0.3 && mark.y <= origin.y + TILE * 0.7),
    ).toBe(true);
    expect(marks.every((mark) => mark.radiusX >= 0.8 && mark.radiusX <= 2)).toBe(true);
    expect(marks.every((mark) => mark.radiusY >= 0.4 && mark.radiusY <= 1)).toBe(true);
    expect(marks.some((mark) => mark.tone === "light")).toBe(true);
    expect(marks.some((mark) => mark.tone === "dark")).toBe(true);
  });

  it("сохраняет рисунок при сдвиге клетки и меняет его для другого варианта", () => {
    const origin = { x: TILE * 2, y: TILE * 4 };
    const marks = roadGravelMarks(7, origin);
    const shifted = roadGravelMarks(7, { x: origin.x + TILE, y: origin.y + TILE });

    expect(shifted).toEqual(marks.map((mark) => ({ ...mark, x: mark.x + TILE, y: mark.y + TILE })));
    expect(roadGravelMarks(8, origin)).not.toEqual(marks);
  });
});
