/** Безопасные представления карты для клиента и компьютерного игрока. */
import { TERRAIN_LAND, TERRAIN_OBSTACLE } from "./map.ts";
import type { GameState } from "./types.ts";
import { emptyMapKnowledge, knowledgeOf, normalizedTerrain } from "./visionMemory.ts";
import { heroObserved, indexOf, objectObserved, sightFor, UNKNOWN_TERRAIN } from "./visionSight.ts";
import type { HeroObservation, ObjectObservation } from "./visionTypes.ts";

/** Рельеф, который знает игрок; неизвестные клетки подставляются без чтения реальной местности. */
export function terrainKnownTo(
  state: GameState,
  player: number,
  unknownAs:
    | typeof TERRAIN_LAND
    | typeof TERRAIN_OBSTACLE
    | typeof UNKNOWN_TERRAIN = UNKNOWN_TERRAIN,
): string[] {
  const memory = knowledgeOf(state, player);
  const sight = sightFor(state, player);
  const rows = normalizedTerrain(state, memory);
  return rows.map((row, y) =>
    row
      .map((symbol, x) => {
        if (sight.terrain.has(indexOf(state, x, y))) {
          return state.map.terrain[y]?.[x] ?? unknownAs;
        }
        return symbol === UNKNOWN_TERRAIN ? unknownAs : symbol;
      })
      .join(""),
  );
}

/** Состояние карты, составленное из видимых данных, последней памяти и известного рельефа. */
export function mapKnowledgeView(
  state: GameState,
  player: number,
  unknownAs: typeof TERRAIN_LAND | typeof TERRAIN_OBSTACLE = TERRAIN_OBSTACLE,
): GameState {
  const players = state.players.map((candidate) =>
    candidate.id === player
      ? candidate
      : { ...candidate, mapKnowledge: emptyMapKnowledge(state.map) },
  );
  return {
    ...state,
    map: { ...state.map, terrain: terrainKnownTo(state, player, unknownAs) },
    players,
    objects: objectObservationsFor(state, player).map(({ object }) => object),
    heroes: heroObservationsFor(state, player).map(({ hero }) => hero),
  };
}

/** Последние известные объекты и текущие наблюдения игрока, без чтения скрытых объектов. */
export function objectObservationsFor(state: GameState, player: number): ObjectObservation[] {
  const sight = sightFor(state, player);
  const memory = knowledgeOf(state, player);
  const observations = new Map<string, ObjectObservation>();
  for (const entry of memory.rememberedObjects) {
    if (!objectObserved(sight, state, entry.object)) {
      observations.set(entry.object.id, {
        object: entry.object,
        current: false,
        seenDay: entry.seenDay,
      });
    }
  }
  for (const object of state.objects) {
    if (objectObserved(sight, state, object)) {
      observations.set(object.id, { object, current: true, seenDay: state.day });
    }
  }
  return [...observations.values()].toSorted((a, b) =>
    a.object.id < b.object.id ? -1 : a.object.id > b.object.id ? 1 : 0,
  );
}

/** Последние известные герои и текущие наблюдения игрока, без чтения скрытых героев. */
export function heroObservationsFor(state: GameState, player: number): HeroObservation[] {
  const sight = sightFor(state, player);
  const memory = knowledgeOf(state, player);
  const observations = new Map<string, HeroObservation>();
  for (const entry of memory.rememberedHeroes) {
    if (entry.hero.owner !== player && !heroObserved(sight, state, player, entry.hero)) {
      observations.set(entry.hero.id, {
        hero: entry.hero,
        current: false,
        seenDay: entry.seenDay,
      });
    }
  }
  for (const hero of state.heroes) {
    if (heroObserved(sight, state, player, hero)) {
      observations.set(hero.id, { hero, current: true, seenDay: state.day });
    }
  }
  return [...observations.values()].toSorted((a, b) =>
    a.hero.id < b.hero.id ? -1 : a.hero.id > b.hero.id ? 1 : 0,
  );
}
