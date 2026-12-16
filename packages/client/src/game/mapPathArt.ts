/** Декоративные слои отметок выбранного пути на карте. */
import { cellsAlong } from "@homamru/core";
import type { GameState, GuardState, Position } from "@homamru/core";
import type * as Phaser from "phaser";
import { cellCenter, TILE } from "./geometry.ts";
import { ZONE_ALPHA, ZONE_COLOR } from "./objectStubs.ts";
import type { Selection } from "./view.ts";
import { PATH_LATER_COLOR, PATH_TODAY_COLOR, UNREACHABLE_COLOR } from "./stubs.ts";

const MARKER_SHADOW_COLOR = 0x101711;
const MARKER_GLEAM_COLOR = 0xfff4d2;
const PATH_DOT_GLOW_RADIUS = TILE * 0.205;
const PATH_DOT_OUTLINE_RADIUS = TILE * 0.175;
export const PATH_DOT_RADIUS = TILE * 0.13;
export const TARGET_RADIUS = TILE * 0.3;

/** Короткие звенья связывают точки маршрута, не закрывая значки в центрах клеток. */
function drawPathLinks(
  graphics: Phaser.GameObjects.Graphics,
  from: Position,
  cells: readonly Position[],
  stepsToday: number,
): void {
  let previous = from;
  for (const [index, cell] of cells.entries()) {
    const start = cellCenter(previous);
    const end = cellCenter(cell);
    const color = index < stepsToday ? PATH_TODAY_COLOR : PATH_LATER_COLOR;
    const point = (ratio: number) => ({
      x: start.x + (end.x - start.x) * ratio,
      y: start.y + (end.y - start.y) * ratio,
    });
    const linkStart = point(0.24);
    const linkEnd = point(0.76);

    graphics.lineStyle(8, color, 0.18);
    graphics.lineBetween(linkStart.x, linkStart.y, linkEnd.x, linkEnd.y);
    graphics.lineStyle(5, MARKER_SHADOW_COLOR, 0.86);
    graphics.lineBetween(linkStart.x, linkStart.y, linkEnd.x, linkEnd.y);
    graphics.lineStyle(2.5, color, 0.86);
    graphics.lineBetween(linkStart.x, linkStart.y, linkEnd.x, linkEnd.y);
    previous = cell;
  }
}

/** Усиливает контраст точек и связывает их звеньями, сохраняя геометрию пути. */
export function drawPathSelection(
  graphics: Phaser.GameObjects.Graphics,
  from: Position,
  cells: readonly Position[],
  stepsToday: number,
): void {
  drawPathLinks(graphics, from, cells, stepsToday);
  for (const [index, cell] of cells.entries()) {
    const center = cellCenter(cell);
    const color = index < stepsToday ? PATH_TODAY_COLOR : PATH_LATER_COLOR;
    const target = index === cells.length - 1;

    if (target) {
      graphics.lineStyle(16, color, 0.2);
      graphics.strokeCircle(center.x, center.y, TARGET_RADIUS);
      graphics.lineStyle(10, MARKER_SHADOW_COLOR, 0.78);
      graphics.strokeCircle(center.x, center.y, TARGET_RADIUS);
      graphics.lineStyle(6, color, 1);
      graphics.strokeCircle(center.x, center.y, TARGET_RADIUS);
    }

    graphics.fillStyle(color, 0.18);
    graphics.fillCircle(center.x, center.y, PATH_DOT_GLOW_RADIUS);
    graphics.fillStyle(MARKER_SHADOW_COLOR, 0.86);
    graphics.fillCircle(center.x, center.y, PATH_DOT_OUTLINE_RADIUS);
    graphics.fillStyle(color, 1);
    graphics.fillCircle(center.x, center.y, PATH_DOT_RADIUS);
    graphics.fillStyle(MARKER_GLEAM_COLOR, 0.42);
    graphics.fillCircle(
      center.x - PATH_DOT_RADIUS * 0.32,
      center.y - PATH_DOT_RADIUS * 0.32,
      PATH_DOT_RADIUS * 0.22,
    );
  }
}

/** Контрастный подклад помогает красному кресту читаться на любой поверхности. */
export function drawUnreachableMarker(
  graphics: Phaser.GameObjects.Graphics,
  target: Position,
): void {
  const center = cellCenter(target);
  const arm = TARGET_RADIUS * 0.8;
  const lines = [
    [center.x - arm, center.y - arm, center.x + arm, center.y + arm],
    [center.x - arm, center.y + arm, center.x + arm, center.y - arm],
  ] as const;

  graphics.lineStyle(12, MARKER_SHADOW_COLOR, 0.72);
  for (const [startX, startY, endX, endY] of lines) {
    graphics.lineBetween(startX, startY, endX, endY);
  }
  graphics.lineStyle(8, UNREACHABLE_COLOR, 1);
  for (const [startX, startY, endX, endY] of lines) {
    graphics.lineBetween(startX, startY, endX, endY);
  }
}

function drawGuardZone(
  graphics: Phaser.GameObjects.Graphics,
  guard: GuardState,
  state: GameState,
): void {
  graphics.fillStyle(ZONE_COLOR, ZONE_ALPHA);
  for (let y = guard.y - 1; y <= guard.y + 1; y += 1) {
    for (let x = guard.x - 1; x <= guard.x + 1; x += 1) {
      const inside = x >= 0 && y >= 0 && x < state.map.width && y < state.map.height;
      if (inside && (x !== guard.x || y !== guard.y)) {
        graphics.fillRect(x * TILE, y * TILE, TILE, TILE);
      }
    }
  }
  const center = cellCenter(guard);
  graphics.lineStyle(6, ZONE_COLOR, 1);
  graphics.strokeCircle(center.x, center.y, TILE * 0.47);
}

/** Рисует выбранный путь и его исход, не затрагивая состояние партии. */
export function drawMapSelection(
  graphics: Phaser.GameObjects.Graphics,
  selection: Selection | null,
  state: GameState,
  hero: Position | undefined,
): void {
  graphics.clear();
  if (selection === null || hero === undefined) {
    return;
  }
  if (!selection.path.found) {
    drawUnreachableMarker(graphics, selection.target);
    return;
  }
  if (selection.fight?.kind === "guard") {
    drawGuardZone(graphics, selection.fight.guard, state);
  }
  const { steps, stepsToday } = selection.path;
  drawPathSelection(graphics, hero, cellsAlong(hero, steps), stepsToday);
}
