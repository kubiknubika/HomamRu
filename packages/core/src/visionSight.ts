/** Геометрия обзора карты и определение того, что наблюдается сейчас. */
import { scoutingBonus } from "./skills.ts";
import type { GameState, HeroState, ObjectState, Position } from "./types.ts";

/** Неизведанная клетка в памяти игрока. */
export const UNKNOWN_TERRAIN = "?";
/** Базовый круг обзора героя; «Разведка» прибавляется отдельно. */
export const HERO_VIEW_RADIUS = 4;
/** Радиус обзора собственного города. */
export const TOWN_VIEW_RADIUS = 2;
const MIN_VISIONS_RANGE = 3;

export interface Sight {
  /** Рельеф, видимый сейчас обычным обзором героя или своего города. */
  readonly terrain: ReadonlySet<number>;
  /** Клетки, в которых «Видения» замечают охранников. */
  readonly guards: ReadonlySet<number>;
  /** Клетки, в которых «Видения» замечают героев. */
  readonly heroes: ReadonlySet<number>;
  /** Клетки, в которых «Видения» замечают города. */
  readonly towns: ReadonlySet<number>;
}

function distanceSquared(a: Position, b: Position): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function inBounds(state: GameState, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < state.map.width && y < state.map.height;
}

export function indexOf(state: GameState, x: number, y: number): number {
  return y * state.map.width + x;
}

function addCircle(state: GameState, cells: Set<number>, center: Position, radius: number): void {
  const squaredRadius = radius * radius;
  const top = Math.max(0, center.y - radius);
  const bottom = Math.min(state.map.height - 1, center.y + radius);
  const left = Math.max(0, center.x - radius);
  const right = Math.min(state.map.width - 1, center.x + radius);
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      if (distanceSquared(center, { x, y }) <= squaredRadius) {
        cells.add(indexOf(state, x, y));
      }
    }
  }
}

/** Дальность обзора героя: 4 клетки и бонус «Разведки» (+1, +2 или +3). */
export function heroViewRadius(hero: HeroState): number {
  return HERO_VIEW_RADIUS + scoutingBonus(hero);
}

/** Дальность «Видений»: сила магии × множитель, но не меньше трёх клеток. */
export function visionsReach(spellPower: number, factor: number): number {
  return Math.max(MIN_VISIONS_RANGE, spellPower * factor);
}

export function visionsRange(state: GameState, hero: HeroState): number {
  if (hero.visions === 0) {
    return 0;
  }
  const spell = state.spells.find((candidate) => candidate.effect === "visions");
  const factor = spell === undefined ? hero.visions : (spell.values[hero.visions - 1] ?? 1);
  return visionsReach(hero.spellPower, factor);
}

/**
 * Уровень «Видений» игрока в клетке: 1 — охранники, 2 — чужие герои, 3 — города.
 * Дальность — круг по прямой, как в прежнем правиле «Видений».
 */
export function visionsAt(state: GameState, player: number, cell: Position): number {
  return Math.max(
    0,
    ...state.heroes
      .filter(
        (hero) =>
          hero.owner === player &&
          hero.visions > 0 &&
          distanceSquared(hero, cell) <= visionsRange(state, hero) ** 2,
      )
      .map((hero) => hero.visions),
  );
}

export function sightFor(state: GameState, player: number): Sight {
  const terrain = new Set<number>();
  for (const hero of state.heroes) {
    if (hero.owner === player) {
      addCircle(state, terrain, hero, heroViewRadius(hero));
    }
  }
  for (const object of state.objects) {
    if (object.type === "town" && object.owner === player) {
      addCircle(state, terrain, object, TOWN_VIEW_RADIUS);
    }
  }

  const guards = new Set(terrain);
  const heroes = new Set(terrain);
  const towns = new Set(terrain);
  for (const hero of state.heroes) {
    if (hero.owner !== player || hero.visions === 0) {
      continue;
    }
    const radius = visionsRange(state, hero);
    const area = new Set<number>();
    addCircle(state, area, hero, radius);
    if (hero.visions >= 1) for (const cell of area) guards.add(cell);
    if (hero.visions >= 2) for (const cell of area) heroes.add(cell);
    if (hero.visions >= 3) for (const cell of area) towns.add(cell);
  }
  return { terrain, guards, heroes, towns };
}

/** Видна ли сейчас местность в клетке обычным обзором героя или собственного города. */
export function isCellVisible(state: GameState, player: number, cell: Position): boolean {
  return (
    inBounds(state, cell.x, cell.y) &&
    sightFor(state, player).terrain.has(indexOf(state, cell.x, cell.y))
  );
}

/** Видимость местности сейчас по строкам карты; `false` означает разведанную или неизвестную клетку. */
export function terrainVisibleTo(state: GameState, player: number): boolean[][] {
  const sight = sightFor(state, player).terrain;
  return Array.from({ length: state.map.height }, (_row, rowIndex) =>
    Array.from({ length: state.map.width }, (_column, columnIndex) =>
      sight.has(indexOf(state, columnIndex, rowIndex)),
    ),
  );
}

export function objectObserved(sight: Sight, state: GameState, object: ObjectState): boolean {
  const cell = indexOf(state, object.x, object.y);
  if (sight.terrain.has(cell)) {
    return true;
  }
  if (object.type === "guard") {
    return sight.guards.has(cell);
  }
  return object.type === "town" && sight.towns.has(cell);
}

export function heroObserved(
  sight: Sight,
  state: GameState,
  player: number,
  hero: HeroState,
): boolean {
  return hero.owner === player || sight.heroes.has(indexOf(state, hero.x, hero.y));
}
