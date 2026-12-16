/** Память игрока о местности, объектах и чужих героях. */
import { TERRAIN_SYMBOLS } from "./map.ts";
import type { GameState, PlayerMapKnowledge, RememberedHero, RememberedObject } from "./types.ts";
import { heroObserved, objectObserved, sightFor, UNKNOWN_TERRAIN } from "./visionSight.ts";

/** Пустое состояние разведки: вся карта неизвестна, памятных объектов ещё нет. */
export function emptyMapKnowledge(map: GameState["map"]): PlayerMapKnowledge {
  return {
    exploredTerrain: Array.from({ length: map.height }, () => UNKNOWN_TERRAIN.repeat(map.width)),
    rememberedObjects: [],
    rememberedHeroes: [],
  };
}

/** Старое сохранение: вся местность разведана, а текущие объекты и герои записаны как увиденные. */
export function fullyRevealedMapKnowledge(state: GameState, player?: number): PlayerMapKnowledge {
  return {
    exploredTerrain: [...state.map.terrain],
    rememberedObjects: state.objects.map((object) => ({ object, seenDay: state.day })),
    rememberedHeroes: state.heroes
      .filter((hero) => player === undefined || hero.owner !== player)
      .map((hero) => ({ hero, seenDay: state.day })),
  };
}

function validTerrain(symbol: string | undefined): symbol is string {
  return (
    symbol === UNKNOWN_TERRAIN ||
    TERRAIN_SYMBOLS.includes(symbol as (typeof TERRAIN_SYMBOLS)[number])
  );
}

export function normalizedTerrain(state: GameState, memory: PlayerMapKnowledge): string[][] {
  return Array.from({ length: state.map.height }, (_row, rowIndex) => {
    const saved = [...(memory.exploredTerrain[rowIndex] ?? "")];
    return Array.from({ length: state.map.width }, (_column, columnIndex) => {
      const symbol = saved[columnIndex];
      return validTerrain(symbol) ? symbol : UNKNOWN_TERRAIN;
    });
  });
}

function sameTerrain(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((row, index) => row === b[index]);
}

function sameObjectMemory(a: RememberedObject, b: RememberedObject): boolean {
  return a.object === b.object && a.seenDay === b.seenDay;
}

function sameHeroMemory(a: RememberedHero, b: RememberedHero): boolean {
  return a.hero === b.hero && a.seenDay === b.seenDay;
}

function sameList<T>(
  a: readonly T[],
  b: readonly T[],
  same: (left: T, right: T) => boolean,
): boolean {
  return (
    a.length === b.length &&
    a.every((item, index) => {
      const other = b[index];
      return other !== undefined && same(item, other);
    })
  );
}

/** Обновляет только наблюдаемую сейчас местность и объекты; невидимые записи остаются снимками. */
export function updateMapKnowledge(state: GameState): GameState {
  let changed = false;
  const players = state.players.map((player) => {
    const old = player.mapKnowledge ?? emptyMapKnowledge(state.map);
    const sight = sightFor(state, player.id);
    const rows = normalizedTerrain(state, old);
    for (const cell of sight.terrain) {
      const x = cell % state.map.width;
      const y = Math.floor(cell / state.map.width);
      const symbol = state.map.terrain[y]?.[x];
      const row = rows[y];
      if (row !== undefined && symbol !== undefined) {
        row[x] = symbol;
      }
    }
    const exploredTerrain = rows.map((row) => row.join(""));

    const observedObjects = state.objects.filter((object) => objectObserved(sight, state, object));
    const observedObjectIds = new Set(observedObjects.map((object) => object.id));
    const rememberedObjects = old.rememberedObjects.filter(
      (entry) =>
        !objectObserved(sight, state, entry.object) && !observedObjectIds.has(entry.object.id),
    );
    for (const object of observedObjects) {
      const prior = old.rememberedObjects.find((entry) => entry.object.id === object.id);
      rememberedObjects.push(
        prior?.object === object && prior.seenDay === state.day
          ? prior
          : { object, seenDay: state.day },
      );
    }

    const observedHeroes = state.heroes.filter(
      (hero) => hero.owner !== player.id && heroObserved(sight, state, player.id, hero),
    );
    const observedHeroIds = new Set(observedHeroes.map((hero) => hero.id));
    const rememberedHeroes = old.rememberedHeroes.filter(
      (entry) =>
        entry.hero.owner !== player.id &&
        !heroObserved(sight, state, player.id, entry.hero) &&
        !observedHeroIds.has(entry.hero.id),
    );
    for (const hero of observedHeroes) {
      const prior = old.rememberedHeroes.find((entry) => entry.hero.id === hero.id);
      rememberedHeroes.push(
        prior?.hero === hero && prior.seenDay === state.day ? prior : { hero, seenDay: state.day },
      );
    }

    const next: PlayerMapKnowledge = { exploredTerrain, rememberedObjects, rememberedHeroes };
    const unchanged =
      sameTerrain(old.exploredTerrain, next.exploredTerrain) &&
      sameList(old.rememberedObjects, next.rememberedObjects, sameObjectMemory) &&
      sameList(old.rememberedHeroes, next.rememberedHeroes, sameHeroMemory);
    if (unchanged && player.mapKnowledge !== undefined) {
      return player;
    }
    changed = true;
    return { ...player, mapKnowledge: next };
  });
  return changed ? { ...state, players } : state;
}

/** Однократная глобальная разведка «земли»: текущие шахты и кучки заменяют их прежние отметки. */
export function surveyEarth(state: GameState, playerId: number): GameState {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (player === undefined) {
    return state;
  }
  const old = player.mapKnowledge ?? emptyMapKnowledge(state.map);
  const rememberedObjects = old.rememberedObjects.filter(
    ({ object }) => object.type !== "mine" && object.type !== "pile",
  );
  for (const object of state.objects) {
    if (object.type === "mine" || object.type === "pile") {
      rememberedObjects.push({ object, seenDay: state.day });
    }
  }
  return {
    ...state,
    players: state.players.map((candidate) =>
      candidate.id === playerId
        ? { ...candidate, mapKnowledge: { ...old, rememberedObjects } }
        : candidate,
    ),
  };
}

/** Однократная глобальная разведка «воздуха»: текущие герои и города заменяют прежние отметки. */
export function surveyAir(state: GameState, playerId: number): GameState {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (player === undefined) {
    return state;
  }
  const old = player.mapKnowledge ?? emptyMapKnowledge(state.map);
  const rememberedObjects = old.rememberedObjects.filter(({ object }) => object.type !== "town");
  for (const object of state.objects) {
    if (object.type === "town") {
      rememberedObjects.push({ object, seenDay: state.day });
    }
  }
  const rememberedHeroes = state.heroes
    .filter((hero) => hero.owner !== playerId)
    .map((hero) => ({ hero, seenDay: state.day }));
  return {
    ...state,
    players: state.players.map((candidate) =>
      candidate.id === playerId
        ? { ...candidate, mapKnowledge: { ...old, rememberedObjects, rememberedHeroes } }
        : candidate,
    ),
  };
}

/** Знания игрока; если поле отсутствует, используется пустая память. */
export function knowledgeOf(state: GameState, player: number): PlayerMapKnowledge {
  return (
    state.players.find((candidate) => candidate.id === player)?.mapKnowledge ??
    emptyMapKnowledge(state.map)
  );
}
