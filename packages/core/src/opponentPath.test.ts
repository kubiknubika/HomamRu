// Путь компьютера не должен выбирать разный остаток маршрута только из-за поворота карты.
import { describe, expect, it } from "vitest";
import { findOpponentPath, findPath } from "./pathfinding.ts";
import { fromPicture, openField, placeHero } from "./testkit.ts";
import type { Direction } from "./types.ts";

const opposite: Record<Direction, Direction> = {
  N: "S",
  NE: "SW",
  E: "W",
  SE: "NW",
  S: "N",
  SW: "NE",
  W: "E",
  NW: "SE",
};

describe("выбор пути компьютера", () => {
  it("одинаково проходит начало равного пути при повороте карты", () => {
    const base = openField(8);
    const original = placeHero(base, 3, 5, 236);
    const rotated = placeHero(base, 4, 2, 236);
    const a = findOpponentPath(original, "A", { x: 2, y: 2 });
    const b = findOpponentPath(rotated, "A", { x: 5, y: 5 });
    expect(a).toMatchObject({ found: true, cost: 341, steps: ["N", "N", "NW"], stepsToday: 2 });
    expect(b).toMatchObject({ found: true, cost: 341, steps: ["S", "S", "SE"], stepsToday: 2 });
    // Обычный интерфейс игрока сохраняет прежний порядок направлений.
    expect(findPath(rotated, "A", { x: 5, y: 5 })).toMatchObject({
      steps: ["SE", "S", "S"],
      stepsToday: 1,
    });
  });

  it("на открытом поле поворот 180° поворачивает начало незавершённого пути", () => {
    const base = openField(8);
    const points = [
      [0, 0],
      [1, 4],
      [3, 5],
      [5, 1],
      [7, 7],
    ] as const;
    for (const [x, y] of points) {
      for (const [tx, ty] of points) {
        for (const movement of [100, 236, 400]) {
          const a = findOpponentPath(placeHero(base, x, y, movement), "A", { x: tx, y: ty });
          const b = findOpponentPath(placeHero(base, 7 - x, 7 - y, movement), "A", {
            x: 7 - tx,
            y: 7 - ty,
          });
          expect(a.found).toBe(true);
          expect(b.found).toBe(true);
          if (!a.found || !b.found || a.cost <= movement) continue;
          expect(b.steps).toEqual(a.steps.map((direction) => opposite[direction]));
          expect(b.stepsToday).toBe(a.stepsToday);
          expect(b.cost).toBe(a.cost);
        }
      }
    }
  });

  it("при повороте преград путь в обход стены тоже поворачивается", () => {
    const rows = [
      "........",
      ".S.#....",
      "...#..T.",
      "...#....",
      "...#....",
      "...#....",
      "........",
      "........",
    ];
    const original = fromPicture(rows);
    const rotated = fromPicture(rows.toReversed().map((row) => [...row].toReversed().join("")));
    const originalHero = original.state.heroes[0];
    const rotatedHero = rotated.state.heroes[0];
    if (originalHero === undefined || rotatedHero === undefined) throw new Error("Нет героя");
    const a = findOpponentPath(
      placeHero(original.state, originalHero.x, originalHero.y, 236),
      "A",
      original.target,
    );
    const b = findOpponentPath(
      placeHero(rotated.state, rotatedHero.x, rotatedHero.y, 236),
      "A",
      rotated.target,
    );
    expect(a.found).toBe(true);
    expect(b.found).toBe(true);
    if (!a.found || !b.found) throw new Error("Путь не найден");
    expect(a.cost).toBeGreaterThan(236);
    expect(b.cost).toBe(a.cost);
    expect(b.steps).toEqual(a.steps.map((direction) => opposite[direction]));
    expect(b.stepsToday).toBe(a.stepsToday);
  });

  it("если путь помещается в текущий ход, выбор остаётся прежним", () => {
    const state = placeHero(openField(8), 3, 5, 1000);
    const before = JSON.stringify(state);
    expect(findOpponentPath(state, "A", { x: 2, y: 2 })).toEqual(
      findPath(state, "A", { x: 2, y: 2 }),
    );
    expect(JSON.stringify(state)).toBe(before);
  });
});
