/**
 * Чтение игрового состояния, пришедшего извне: из сохранения и дампа.
 * Состояние читается терпимо: чего нет — берётся начальное значение, чего игра не знает — убирается.
 * Правила и таблица начальных значений: docs/mechanics/04-save.md, «Сохранения других версий».
 * Описание полей: docs/mechanics/00-state-and-commands.md.
 */
import { readFate, readOutcome } from "./statePlayers.ts";
import {
  heroIdOf,
  levelOf,
  MAX_PLAYERS,
  MAX_STACKS,
  POWER_PER_CREATURE,
  STATE_VERSION,
  isPassableTerrain,
  TERRAIN_LAND,
  TERRAIN_SYMBOLS,
  updateMapKnowledge,
} from "@homamru/core";
import type {
  ArmyStack,
  BuildingDefinition,
  GameState,
  HeroKind,
  HeroState,
  MapState,
  ObjectState,
  Position,
  SpellDefinition,
} from "@homamru/core";
import { z } from "zod";
import type { SaveDefaults } from "./defaults.ts";
import { readHeroMagic, readSpells } from "./spells.ts";
import { readBattle } from "./stateBattle.ts";
import { readPlayerMapKnowledge } from "./stateMapKnowledge.ts";
import {
  armyStackSchema,
  cellSchema,
  DEFAULTS,
  heroSchema,
  looseStateSchema,
  NO_HERO,
  NO_RESOURCES,
  objectSchema,
} from "./stateSchemas.ts";
import type { LooseState } from "./stateSchemas.ts";
import {
  readHeroKind,
  readHeroKinds,
  readOpponentRules,
  readTavern,
  readTavernRules,
} from "./stateTavern.ts";
import { readBuildings, readCreatures, readTown } from "./stateTown.ts";

/** Из списка произвольных данных — только то, что читается по схеме. */
function readable<S extends z.ZodType>(items: readonly unknown[], schema: S): z.infer<S>[] {
  return items.flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Незнакомые символы местности заменяются обычной землёй. Строки разной длины — `null`. */
function readTerrain(rows: readonly string[]): string[] | null {
  const width = rows[0]?.length ?? 0;
  if (rows.some((row) => row.length !== width)) {
    return null;
  }
  return rows.map((row) =>
    [...row]
      .map((symbol) =>
        TERRAIN_SYMBOLS.includes(symbol as (typeof TERRAIN_SYMBOLS)[number])
          ? symbol
          : TERRAIN_LAND,
      )
      .join(""),
  );
}

/** Первая клетка земли, если читать карту по строкам. На ней стоит тот, кому больше негде. */
function firstLand(terrain: readonly string[]): Position | null {
  for (const [y, row] of terrain.entries()) {
    const x = [...row].findIndex(isPassableTerrain);
    if (x >= 0) {
      return { x, y };
    }
  }
  return null;
}

/** Клетка земли из записи; иначе запасная. */
function landCell(raw: unknown, terrain: readonly string[], fallback: Position): Position {
  const cell = cellSchema.safeParse(raw);
  return cell.success && isPassableTerrain(terrain[cell.data.y]?.[cell.data.x] ?? "")
    ? cell.data
    : fallback;
}

/** Армия героя: отряды знакомых существ, не больше семи; если таких нет — начальная армия. */
function readArmy(
  items: readonly unknown[],
  known: ReadonlySet<string>,
  defaults: SaveDefaults,
): readonly ArmyStack[] {
  const army = readable(items, armyStackSchema)
    .filter((stack) => known.has(stack.creature))
    .slice(0, MAX_STACKS);
  return army.length > 0 ? army : defaults.heroArmy;
}

/**
 * Объекты, которые игра понимает: известного вида, на карте, не больше одного в клетке;
 * охранник — из знакомых существ.
 */
function readObjects(
  items: readonly unknown[],
  terrain: readonly string[],
  known: ReadonlySet<string>,
  buildings: readonly BuildingDefinition[],
  spells: readonly SpellDefinition[],
): ObjectState[] {
  const taken = new Set<string>();
  const objects: ObjectState[] = [];
  for (const object of readable(items, objectSchema)) {
    const key = `${object.x},${object.y}`;
    const unknownGuard = object.type === "guard" && !known.has(object.creature);
    // Городов у игрока может быть несколько: второй он захватывает (40-two-players.md).
    if (terrain[object.y]?.[object.x] === undefined || taken.has(key) || unknownGuard) {
      continue;
    }
    taken.add(key);
    if (object.type === "town") {
      objects.push(readTown(object, buildings, known, spells));
      continue;
    }
    if (object.type === "guard") {
      // Сила — число существ в тысячных; если она с числом не сходится, дробь роста сбрасывается.
      const fits = Math.floor(object.power / POWER_PER_CREATURE) === object.count;
      objects.push(fits ? object : { ...object, power: object.count * POWER_PER_CREATURE });
    } else {
      objects.push(object);
    }
  }
  return objects;
}

type LooseHero = z.infer<typeof heroSchema> | typeof NO_HERO;

interface HeroContext {
  readonly terrain: readonly string[];
  readonly starts: readonly Position[];
  readonly land: Position;
  readonly known: ReadonlySet<string>;
  readonly defaults: SaveDefaults;
  readonly kinds: readonly HeroKind[];
  readonly spells: readonly SpellDefinition[];
}

function readHero(hero: LooseHero, index: number, context: HeroContext): HeroState {
  const owner = hero.owner ?? Math.min(index, MAX_PLAYERS - 1);
  // Клетки нет или она вне карты — герой встаёт на стартовую клетку своего игрока.
  const start = context.starts[owner] ?? context.land;
  const { x, y } = hero;
  const inside = x !== undefined && y !== undefined && context.terrain[y]?.[x] !== undefined;
  return {
    id: hero.id ?? heroIdOf(owner),
    owner,
    ...readHeroKind(hero.kind, hero.name, context.kinds),
    x: inside ? x : start.x,
    y: inside ? y : start.y,
    movement: hero.movement,
    attack: hero.attack,
    defense: hero.defense,
    ...readHeroMagic(hero, context.spells),
    army: readArmy(hero.army, context.known, context.defaults),
    experience: hero.experience,
    // Уровень всегда считается по опыту.
    level: levelOf(hero.experience),
  };
}

/** Второй проход: значения, зависящие друг от друга. `null` — партию продолжить нельзя. */
function finishState(loose: LooseState, defaults: SaveDefaults): GameState | null {
  const terrain = readTerrain(loose.map.terrain);
  const land = terrain === null ? null : firstLand(terrain);
  if (terrain === null || land === null) {
    return null;
  }
  const starts = loose.map.starts
    .slice(0, MAX_PLAYERS)
    .map((start) => landCell(start, terrain, land));
  const creatures = readCreatures(loose.creatures, defaults);
  const known = new Set(creatures.map((creature) => creature.id));
  // Списка героев нет — по герою каждому игроку, о котором в записи хоть что-то есть.
  // После поражения героя нет, и это не пропуск.
  const count = Math.max(1, Math.min(MAX_PLAYERS, Math.max(loose.players.length, starts.length)));
  const saved = readable(loose.heroes, heroSchema);
  const listed =
    saved.length > 0 || loose.outcome !== null
      ? saved
      : Array.from({ length: count }, () => NO_HERO);
  const kinds = readHeroKinds(loose.heroKinds, defaults);
  const rules = readTavernRules(loose.tavern, known, defaults);
  const spells = readSpells(loose.spells, defaults.spells);
  const context = { terrain, starts, land, known, defaults, kinds, spells };
  const heroes = listed.map((hero, index) => readHero(hero, index, context));
  const buildings = readBuildings(loose.buildings, defaults);
  const objects = readObjects(loose.objects, terrain, known, buildings, spells);
  // Игроков столько, сколько нужно героям и шахтам, но не меньше одного и не больше предела.
  const owners = [
    ...heroes.map((hero) => hero.owner),
    ...objects.map((object) =>
      object.type === "mine" || object.type === "town" ? (object.owner ?? 0) : 0,
    ),
  ];
  const playerCount = Math.max(
    1,
    Math.min(loose.players.length, MAX_PLAYERS),
    ...owners.map((owner) => owner + 1),
  );
  const fates = Array.from({ length: playerCount }, (_, id) =>
    readFate(loose.players[id], id, heroes, objects),
  );
  const mapState: MapState = {
    id: loose.map.id,
    name: loose.map.name,
    width: terrain[0]?.length ?? 0,
    height: terrain.length,
    terrain,
    starts,
    ...(loose.map.daysLimit === undefined ? {} : { daysLimit: loose.map.daysLimit }),
  };
  const readRememberedObject = (raw: unknown) =>
    readObjects([raw], terrain, known, buildings, spells)[0];
  const readRememberedHero = (hero: z.infer<typeof heroSchema>, index: number) =>
    readHero(hero, index, context);
  const players = Array.from({ length: playerCount }, (_, id) => ({
    id,
    kind: loose.players[id]?.kind ?? DEFAULTS.playerKind,
    eliminated: fates[id]?.eliminated ?? DEFAULTS.eliminated,
    townlessDays: fates[id]?.townlessDays ?? DEFAULTS.townlessDays,
    resources: loose.players[id]?.resources ?? NO_RESOURCES,
    tavern: readTavern(
      loose.players[id]?.tavern,
      objects.some((object) => object.type === "town" && object.owner === id),
      heroes.find((hero) => hero.owner === id)?.kind,
      { kinds, rules, known, defaults },
    ),
    mapKnowledge: readPlayerMapKnowledge({
      raw: loose.players[id]?.mapKnowledge,
      map: mapState,
      objects,
      heroes,
      day: loose.day,
      playerId: id,
      playerCount,
      readObject: readRememberedObject,
      readHero: readRememberedHero,
    }),
  }));
  const state: GameState = {
    version: STATE_VERSION,
    rng: loose.rng,
    map: mapState,
    players,
    heroes,
    objects,
    day: loose.day,
    currentPlayer: loose.currentPlayer < playerCount ? loose.currentPlayer : DEFAULTS.currentPlayer,
    creatures,
    buildings,
    heroKinds: kinds,
    spells,
    tavern: rules,
    opponent: readOpponentRules(loose.opponent, buildings, defaults),
    battle: readBattle(loose.battle, heroes, objects, creatures),
    ...readOutcome(loose, fates),
  };
  return updateMapKnowledge(state);
}

/**
 * Читает состояние из произвольных данных. `null` — в данных нет того, без чего партию
 * не продолжить: местности, или на карте нет ни одной клетки земли.
 */
export function readState(raw: unknown, defaults: SaveDefaults): GameState | null {
  const loose = looseStateSchema.safeParse(raw);
  return loose.success ? finishState(loose.data, defaults) : null;
}
