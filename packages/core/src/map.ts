/**
 * Карта приключений: местность, шаги, проверка описания карты.
 * Спецификации: docs/mechanics/01-adventure-map.md и 02-hero-movement.md.
 */
import type { HeroKind } from "./tavernTypes.ts";
import type { CreatureDefinition } from "./battle/types.ts";
import { contentErrors } from "./mapContent.ts";
import { townErrors } from "./townContent.ts";
import type { BuildingDefinition, Direction, MapDefinition, MapState, Position } from "./types.ts";

export const TERRAIN_LAND = ".";
export const TERRAIN_OBSTACLE = "#";
/** Дорога: движение по ней дешевле обычного шага. */
export const TERRAIN_ROAD = "=";
/** Трудная местность: движение по ней дороже обычного шага. */
export const TERRAIN_ROUGH = "~";
export const TERRAIN_SYMBOLS = [
  TERRAIN_LAND,
  TERRAIN_OBSTACLE,
  TERRAIN_ROAD,
  TERRAIN_ROUGH,
] as const;

const PASSABLE_TERRAIN = new Set<string>([TERRAIN_LAND, TERRAIN_ROAD, TERRAIN_ROUGH]);
const ROAD_STEP_PERCENT = 75;
const ROUGH_PENALTY_PERCENT = 50;

const MIN_MAP_SIZE = 8;
const MAX_MAP_SIZE = 144;
export const MAX_PLAYERS = 4;

const STRAIGHT_STEP_COST = 100;
const DIAGONAL_STEP_COST = 141;

interface Delta {
  readonly dx: number;
  readonly dy: number;
}

const DELTAS: Readonly<Record<Direction, Delta>> = {
  N: { dx: 0, dy: -1 },
  NE: { dx: 1, dy: -1 },
  E: { dx: 1, dy: 0 },
  SE: { dx: 1, dy: 1 },
  S: { dx: 0, dy: 1 },
  SW: { dx: -1, dy: 1 },
  W: { dx: -1, dy: 0 },
  NW: { dx: -1, dy: -1 },
};

/** Смещение шага; для неизвестного направления — `undefined`. */
export function deltaOf(direction: string): Delta | undefined {
  return Object.hasOwn(DELTAS, direction) ? DELTAS[direction as Direction] : undefined;
}

/** Сколько стоит шаг в клетку такого рельефа; скидка «Поиска пути» уменьшает только надбавку. */
export function stepCost(
  delta: Delta,
  terrain: string = TERRAIN_LAND,
  pathfindingReductionPercent = 0,
): number {
  const base = delta.dx !== 0 && delta.dy !== 0 ? DIAGONAL_STEP_COST : STRAIGHT_STEP_COST;
  if (terrain === TERRAIN_ROAD) {
    return Math.floor((base * ROAD_STEP_PERCENT) / 100);
  }
  if (terrain === TERRAIN_ROUGH) {
    const remainingPenalty = 100 - Math.max(0, Math.min(100, pathfindingReductionPercent));
    const surcharge = Math.floor((base * ROUGH_PENALTY_PERCENT * remainingPenalty) / 10_000);
    return base + surcharge;
  }
  return base;
}

/** Стоимость шага из (x, y) в соседнюю клетку; штраф берётся с клетки назначения. */
export function stepCostAt(
  map: MapState,
  x: number,
  y: number,
  delta: Delta,
  pathfindingReductionPercent = 0,
): number {
  const destination = map.terrain[y + delta.dy]?.[x + delta.dx] ?? TERRAIN_OBSTACLE;
  return stepCost(delta, destination, pathfindingReductionPercent);
}

/** Может ли герой встать на клетку рельефа. */
export function isPassableTerrain(symbol: string): boolean {
  return PASSABLE_TERRAIN.has(symbol);
}

/** Клетка на карте и проходимая местность (равнина, дорога или трудная местность). */
export function isLand(map: MapState, x: number, y: number): boolean {
  return (
    x >= 0 &&
    y >= 0 &&
    x < map.width &&
    y < map.height &&
    isPassableTerrain(map.terrain[y]?.[x] ?? "")
  );
}

/**
 * Пускает ли местность шаг из клетки (x, y) по смещению.
 * Герои здесь не учитываются.
 */
export function terrainAllowsStep(map: MapState, x: number, y: number, delta: Delta): boolean {
  if (!isLand(map, x + delta.dx, y + delta.dy)) {
    return false;
  }
  if (delta.dx !== 0 && delta.dy !== 0) {
    // Нельзя протиснуться по диагонали между двумя преградами.
    return isLand(map, x + delta.dx, y) || isLand(map, x, y + delta.dy);
  }
  return true;
}

/** Ошибка в описании карты: какое поле и что не так. */
export interface MapError {
  readonly field: string;
  readonly message: string;
}

function terrainErrors(terrain: readonly string[]): MapError[] {
  const errors: MapError[] = [];
  const height = terrain.length;
  const width = terrain[0]?.length ?? 0;
  if (
    height < MIN_MAP_SIZE ||
    height > MAX_MAP_SIZE ||
    width < MIN_MAP_SIZE ||
    width > MAX_MAP_SIZE
  ) {
    errors.push({
      field: "terrain",
      message: `Размер карты ${width}×${height}; допустимо от ${MIN_MAP_SIZE}×${MIN_MAP_SIZE} до ${MAX_MAP_SIZE}×${MAX_MAP_SIZE}.`,
    });
  }
  terrain.forEach((row, y) => {
    if (row.length !== width) {
      errors.push({
        field: `terrain.${y}`,
        message: `Строка ${y + 1} длиной ${row.length}, а первая строка длиной ${width}.`,
      });
    }
    [...row].forEach((symbol, x) => {
      if (!TERRAIN_SYMBOLS.includes(symbol as (typeof TERRAIN_SYMBOLS)[number])) {
        errors.push({
          field: `terrain.${y}`,
          message: `Неизвестный символ «${symbol}»: строка ${y + 1}, столбец ${x + 1}.`,
        });
      }
    });
  });
  return errors;
}

/** Проверяет карту по смыслу. Пустой список — карта верна. */
export function validateMap(
  map: MapDefinition,
  creatures: readonly CreatureDefinition[],
  buildings: readonly BuildingDefinition[] = [],
  heroes: readonly HeroKind[] = [],
): MapError[] {
  const errors = terrainErrors(map.terrain);
  if (map.players.length < 1 || map.players.length > MAX_PLAYERS) {
    errors.push({
      field: "players",
      message: `Игроков ${map.players.length}; допустимо от 1 до ${MAX_PLAYERS}.`,
    });
  }
  const taken = new Set<string>();
  map.players.forEach((player, index) => {
    const { x, y } = player.hero;
    const field = `players.${index}.hero`;
    const symbol = map.terrain[y]?.[x];
    if (!Number.isInteger(x) || !Number.isInteger(y) || symbol === undefined) {
      errors.push({ field, message: `Герой стоит вне карты: клетка (${x}, ${y}).` });
      return;
    }
    if (!isPassableTerrain(symbol)) {
      errors.push({ field, message: `Герой стоит не на земле: клетка (${x}, ${y}).` });
    }
    const key = `${x},${y}`;
    if (taken.has(key)) {
      errors.push({ field, message: `В клетке (${x}, ${y}) уже стоит другой герой.` });
    }
    taken.add(key);
  });
  errors.push(
    ...objectErrors(map, taken),
    ...contentErrors(map, creatures, heroes),
    ...townErrors(map, creatures, buildings),
  );
  return errors;
}

/** Проверяет объекты карты: место и числа (20-map-objects.md). `taken` — клетки героев. */
function objectErrors(map: MapDefinition, taken: Set<string>): MapError[] {
  const errors: MapError[] = [];
  (map.objects ?? []).forEach((object, index) => {
    const { x, y } = object;
    const field = `objects.${index}`;
    const symbol = map.terrain[y]?.[x];
    if (!Number.isInteger(x) || !Number.isInteger(y) || symbol === undefined) {
      errors.push({ field, message: `Объект стоит вне карты: клетка (${x}, ${y}).` });
      return;
    }
    if (!isPassableTerrain(symbol)) {
      errors.push({ field, message: `Объект стоит не на земле: клетка (${x}, ${y}).` });
    }
    const key = `${x},${y}`;
    if (taken.has(key)) {
      errors.push({ field, message: `Клетка (${x}, ${y}) уже занята героем или другим объектом.` });
    }
    taken.add(key);
    if (object.type === "pile" && object.amount !== undefined) {
      if (!Number.isInteger(object.amount) || object.amount < 1) {
        errors.push({
          field,
          message: `Количество в кучке ${object.amount}; должно быть целым, не меньше 1.`,
        });
      }
    }
  });
  map.players.forEach((player, index) => {
    for (const [resource, amount] of Object.entries(player.resources ?? {})) {
      if (amount !== undefined && (!Number.isInteger(amount) || amount < 0)) {
        errors.push({
          field: `players.${index}.resources.${resource}`,
          message: `Запас ${amount}; должен быть целым, не меньше 0.`,
        });
      }
    }
  });
  return errors;
}

/** Клетки, через которые проходит путь из клетки `from` (сама она не входит). */
export function cellsAlong(from: Position, steps: readonly Direction[]): Position[] {
  const cells: Position[] = [];
  let { x, y } = from;
  for (const direction of steps) {
    const delta = DELTAS[direction];
    x += delta.dx;
    y += delta.dy;
    cells.push({ x, y });
  }
  return cells;
}
