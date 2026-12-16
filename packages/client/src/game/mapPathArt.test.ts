import type * as Phaser from "phaser";
import { expect, it } from "vitest";
import { cellCenter, TILE } from "./geometry.ts";
import {
  drawPathSelection,
  drawUnreachableMarker,
  PATH_DOT_RADIUS,
  TARGET_RADIUS,
} from "./mapPathArt.ts";
import { PATH_LATER_COLOR, PATH_TODAY_COLOR, UNREACHABLE_COLOR } from "./stubs.ts";

type DrawCall =
  | {
      readonly kind: "fill";
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly color: number;
      readonly alpha: number;
    }
  | {
      readonly kind: "stroke";
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly width: number;
      readonly color: number;
      readonly alpha: number;
    }
  | {
      readonly kind: "line";
      readonly startX: number;
      readonly startY: number;
      readonly endX: number;
      readonly endY: number;
      readonly width: number;
      readonly color: number;
      readonly alpha: number;
    };

function recordingGraphics(): {
  readonly calls: DrawCall[];
  readonly graphics: Phaser.GameObjects.Graphics;
} {
  const calls: DrawCall[] = [];
  let fill = { color: 0, alpha: 1 };
  let stroke = { width: 0, color: 0, alpha: 1 };
  const graphics = {
    fillStyle: (color: number, alpha: number) => {
      fill = { color, alpha };
      return graphics;
    },
    fillCircle: (x: number, y: number, radius: number) => {
      calls.push({ kind: "fill", x, y, radius, ...fill });
      return graphics;
    },
    lineStyle: (width: number, color: number, alpha: number) => {
      stroke = { width, color, alpha };
      return graphics;
    },
    strokeCircle: (x: number, y: number, radius: number) => {
      calls.push({ kind: "stroke", x, y, radius, ...stroke });
      return graphics;
    },
    lineBetween: (startX: number, startY: number, endX: number, endY: number) => {
      calls.push({ kind: "line", startX, startY, endX, endY, ...stroke });
      return graphics;
    },
  } as unknown as Phaser.GameObjects.Graphics;
  return { calls, graphics };
}

it("связывает точки пути, сохраняя их центры, радиусы и цвета дней", () => {
  const cells = [
    { x: 2, y: 1 },
    { x: 3, y: 1 },
  ];
  const original = structuredClone(cells);
  const { calls, graphics } = recordingGraphics();

  drawPathSelection(graphics, { x: 1, y: 1 }, cells, 1);

  expect(cells).toEqual(original);
  const origin = cellCenter({ x: 1, y: 1 });
  const today = cellCenter({ x: 2, y: 1 });
  const later = cellCenter({ x: 3, y: 1 });
  const links = calls.filter(
    (call): call is Extract<DrawCall, { kind: "line" }> => call.kind === "line",
  );
  expect(links).toEqual(
    [
      { from: origin, to: today, color: PATH_TODAY_COLOR },
      { from: today, to: later, color: PATH_LATER_COLOR },
    ].flatMap(({ from, to, color }) => {
      const startX = from.x + (to.x - from.x) * 0.24;
      const startY = from.y + (to.y - from.y) * 0.24;
      const endX = from.x + (to.x - from.x) * 0.76;
      const endY = from.y + (to.y - from.y) * 0.76;
      return [
        { kind: "line", startX, startY, endX, endY, width: 8, color, alpha: 0.18 },
        {
          kind: "line",
          startX,
          startY,
          endX,
          endY,
          width: 5,
          color: 0x101711,
          alpha: 0.86,
        },
        { kind: "line", startX, startY, endX, endY, width: 2.5, color, alpha: 0.86 },
      ];
    }),
  );
  const cores = calls.filter(
    (call): call is Extract<DrawCall, { kind: "fill" }> =>
      call.kind === "fill" && call.radius === PATH_DOT_RADIUS,
  );
  expect(cores).toEqual([
    { kind: "fill", ...today, radius: PATH_DOT_RADIUS, color: PATH_TODAY_COLOR, alpha: 1 },
    { kind: "fill", ...later, radius: PATH_DOT_RADIUS, color: PATH_LATER_COLOR, alpha: 1 },
  ]);
  const fills = calls.filter(
    (call): call is Extract<DrawCall, { kind: "fill" }> => call.kind === "fill",
  );
  expect(fills.map(({ x, y, radius, color, alpha }) => ({ x, y, radius, color, alpha }))).toEqual([
    { ...today, radius: TILE * 0.205, color: PATH_TODAY_COLOR, alpha: 0.18 },
    { ...today, radius: TILE * 0.175, color: 0x101711, alpha: 0.86 },
    { ...today, radius: PATH_DOT_RADIUS, color: PATH_TODAY_COLOR, alpha: 1 },
    {
      x: today.x - PATH_DOT_RADIUS * 0.32,
      y: today.y - PATH_DOT_RADIUS * 0.32,
      radius: PATH_DOT_RADIUS * 0.22,
      color: 0xfff4d2,
      alpha: 0.42,
    },
    { ...later, radius: TILE * 0.205, color: PATH_LATER_COLOR, alpha: 0.18 },
    { ...later, radius: TILE * 0.175, color: 0x101711, alpha: 0.86 },
    { ...later, radius: PATH_DOT_RADIUS, color: PATH_LATER_COLOR, alpha: 1 },
    {
      x: later.x - PATH_DOT_RADIUS * 0.32,
      y: later.y - PATH_DOT_RADIUS * 0.32,
      radius: PATH_DOT_RADIUS * 0.22,
      color: 0xfff4d2,
      alpha: 0.42,
    },
  ]);

  const targetRings = calls.filter(
    (call): call is Extract<DrawCall, { kind: "stroke" }> => call.kind === "stroke",
  );
  expect(targetRings).toEqual([
    {
      kind: "stroke",
      ...later,
      radius: TARGET_RADIUS,
      width: 16,
      color: PATH_LATER_COLOR,
      alpha: 0.2,
    },
    {
      kind: "stroke",
      ...later,
      radius: TARGET_RADIUS,
      width: 10,
      color: 0x101711,
      alpha: 0.78,
    },
    {
      kind: "stroke",
      ...later,
      radius: TARGET_RADIUS,
      width: 6,
      color: PATH_LATER_COLOR,
      alpha: 1,
    },
  ]);
});

it("не рисует ничего для пустого пути", () => {
  const { calls, graphics } = recordingGraphics();
  drawPathSelection(graphics, { x: 1, y: 1 }, [], 0);
  expect(calls).toEqual([]);
});

it("обводит недостижимый крест тёмным подкладом без сдвига и смены красного цвета", () => {
  const target = { x: 4, y: 2 };
  const { calls, graphics } = recordingGraphics();
  drawUnreachableMarker(graphics, target);

  const center = cellCenter(target);
  const arm = TARGET_RADIUS * 0.8;
  const lines = calls.filter(
    (call): call is Extract<DrawCall, { kind: "line" }> => call.kind === "line",
  );
  expect(lines).toEqual(
    [
      { width: 12, color: 0x101711, alpha: 0.72 },
      { width: 12, color: 0x101711, alpha: 0.72 },
      { width: 8, color: UNREACHABLE_COLOR, alpha: 1 },
      { width: 8, color: UNREACHABLE_COLOR, alpha: 1 },
    ].map((style, index) => ({
      kind: "line",
      startX: center.x - arm,
      startY: center.y - (index % 2 === 0 ? arm : -arm),
      endX: center.x + arm,
      endY: center.y + (index % 2 === 0 ? arm : -arm),
      ...style,
    })),
  );
  expect(arm).toBe(TILE * 0.24);
});
