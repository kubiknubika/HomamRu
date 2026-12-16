/** Цели компьютерного героя на карте с учётом личных знаний и текущей видимости. */
import { weeklySafe } from "./opponentRisk.ts";
import { findOpponentPath } from "./pathfinding.ts";
import type { PathResult } from "./pathfinding.ts";
import { deltaOf, isPassableTerrain } from "./map.ts";
import { UNKNOWN_TERRAIN } from "./vision.ts";
import type { GameState, HeroState, Position } from "./types.ts";

export type FoundPath = Extract<PathResult, { found: true }>;

interface CellTarget {
  readonly path: FoundPath;
  readonly strength: number;
  readonly cell: Position;
}

export function pathTo(state: GameState, hero: HeroState, cell: Position): FoundPath | undefined {
  const path = findOpponentPath(state, hero.id, cell);
  return path.found && path.steps.length > 0 ? path : undefined;
}

export function pathsTo(
  state: GameState,
  hero: HeroState,
  cells: readonly Position[],
): CellTarget[] {
  return cells.flatMap((cell) => {
    const path = pathTo(state, hero, cell);
    return path === undefined ? [] : [{ path, strength: 0, cell }];
  });
}

/** Хеш состояния жребия и клетки; генератор не продвигается и состояние не меняется. */
function targetHash(state: GameState, cell: Position): number {
  let hash = (state.rng.s ^ Math.imul(cell.x, 0x9e3779b1) ^ Math.imul(cell.y, 0x85ebca6b)) | 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/** Ближайшая безопасная от нового прироста бесплатная цель без зависимости от порядка объектов. */
export function freePath(
  state: GameState,
  hero: HeroState,
  targets: readonly CellTarget[],
): FoundPath | undefined {
  const scored = targets
    .filter((target) => weeklySafe(state, hero, target.path))
    .map((target) => {
      const hash = targetHash(state, target.cell);
      return { target, hash };
    });
  return scored.toSorted(
    (a, b) =>
      a.target.path.cost - b.target.path.cost ||
      a.hash - b.hash ||
      a.target.cell.x - b.target.cell.x ||
      a.target.cell.y - b.target.cell.y,
  )[0]?.target.path;
}

/** Ближайшая исследуемая граница; сегодняшний маршрут не выходит из текущей видимости. */
export function explorationPath(
  state: GameState,
  hero: HeroState,
  terrain: readonly string[],
  visible: readonly boolean[][],
): FoundPath | undefined {
  const width = state.map.width;
  const height = state.map.height;
  const occupied = new Set(
    [...state.objects, ...state.heroes].map((thing) => `${String(thing.x)},${String(thing.y)}`),
  );
  const frontier: Position[] = [];
  for (let y = 0; y < height; y += 1) {
    const row = terrain[y];
    if (row === undefined) continue;
    for (let x = 0; x < width; x += 1) {
      const symbol = row[x];
      if (
        symbol === undefined ||
        symbol === UNKNOWN_TERRAIN ||
        !isPassableTerrain(symbol) ||
        visible[y]?.[x] !== true ||
        occupied.has(`${String(x)},${String(y)}`)
      ) {
        continue;
      }
      let revealsUnknown = false;
      for (const direction of ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const) {
        const delta = deltaOf(direction);
        if (delta === undefined) continue;
        const nx = x + delta.dx;
        const ny = y + delta.dy;
        if (
          nx >= 0 &&
          ny >= 0 &&
          nx < width &&
          ny < height &&
          terrain[ny]?.[nx] === UNKNOWN_TERRAIN
        ) {
          revealsUnknown = true;
          break;
        }
      }
      if (revealsUnknown) frontier.push({ x, y });
    }
  }
  const reachable = pathsTo(state, hero, frontier).filter(({ path }) => {
    let x = hero.x;
    let y = hero.y;
    const today = path.steps.slice(0, path.stepsToday);
    return (
      today.length > 0 &&
      today.every((direction) => {
        const delta = deltaOf(direction);
        if (delta === undefined) return false;
        x += delta.dx;
        y += delta.dy;
        return visible[y]?.[x] === true;
      })
    );
  });
  return reachable.toSorted(
    (a, b) =>
      a.path.cost - b.path.cost ||
      targetHash(state, a.cell) - targetHash(state, b.cell) ||
      a.cell.x - b.cell.x ||
      a.cell.y - b.cell.y,
  )[0]?.path;
}
