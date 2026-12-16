/** Чтение личной разведки из сохранения и миграция старых записей. */
import { emptyMapKnowledge, TERRAIN_SYMBOLS } from "@homamru/core";
import type {
  HeroState,
  MapState,
  ObjectState,
  PlayerMapKnowledge,
  RememberedHero,
  RememberedObject,
} from "@homamru/core";
import { z } from "zod";
import { heroSchema } from "./stateSchemas.ts";

const playerMapKnowledgeSchema = z.object({
  exploredTerrain: z.array(z.string()).optional(),
  rememberedObjects: z.array(z.unknown()).optional(),
  rememberedHeroes: z.array(z.unknown()).optional(),
});

const rememberedObjectSchema = z.object({
  object: z.unknown(),
  seenDay: z.unknown().optional(),
});

const rememberedHeroSchema = z.object({
  hero: heroSchema,
  seenDay: z.unknown().optional(),
});

function rememberedDay(raw: unknown, current: number): number {
  const parsed = z.int().min(1).safeParse(raw);
  return parsed.success ? Math.min(parsed.data, current) : current;
}

export interface PlayerMapKnowledgeInput {
  readonly raw: unknown;
  readonly map: MapState;
  readonly objects: readonly ObjectState[];
  readonly heroes: readonly HeroState[];
  readonly day: number;
  readonly playerId: number;
  readonly playerCount: number;
  readonly readObject: (raw: unknown) => ObjectState | undefined;
  readonly readHero: (raw: z.infer<typeof heroSchema>, index: number) => HeroState;
}

/** Читает карту игрока; без поля в старом сохранении — вся местность и все позиции известны. */
export function readPlayerMapKnowledge(input: PlayerMapKnowledgeInput): PlayerMapKnowledge {
  const { raw, map, objects, heroes, day, playerId, playerCount } = input;
  if (raw === undefined) {
    return {
      exploredTerrain: [...map.terrain],
      rememberedObjects: objects.map((object) => ({ object, seenDay: day })),
      rememberedHeroes: heroes
        .filter((hero) => hero.owner !== playerId)
        .map((hero) => ({ hero, seenDay: day })),
    };
  }
  const parsed = playerMapKnowledgeSchema.safeParse(raw);
  if (!parsed.success) {
    return emptyMapKnowledge(map);
  }

  const exploredTerrain = Array.from({ length: map.height }, (_row, rowIndex) => {
    const saved = [...(parsed.data.exploredTerrain?.[rowIndex] ?? "")];
    return Array.from({ length: map.width }, (_column, columnIndex) => {
      const symbol = saved[columnIndex];
      return symbol === "?" || TERRAIN_SYMBOLS.includes(symbol as (typeof TERRAIN_SYMBOLS)[number])
        ? symbol
        : "?";
    }).join("");
  });

  const rememberedObjects = new Map<string, RememberedObject>();
  for (const entry of parsed.data.rememberedObjects ?? []) {
    const saved = rememberedObjectSchema.safeParse(entry);
    if (!saved.success) {
      continue;
    }
    const object = input.readObject(saved.data.object);
    if (object !== undefined) {
      rememberedObjects.set(object.id, {
        object,
        seenDay: rememberedDay(saved.data.seenDay, day),
      });
    }
  }

  const rememberedHeroes = new Map<string, RememberedHero>();
  for (const entry of parsed.data.rememberedHeroes ?? []) {
    const saved = rememberedHeroSchema.safeParse(entry);
    if (!saved.success) {
      continue;
    }
    const hero = saved.data.hero;
    if (
      hero.id === undefined ||
      hero.owner === undefined ||
      hero.owner === playerId ||
      hero.owner >= playerCount ||
      hero.x === undefined ||
      hero.y === undefined ||
      map.terrain[hero.y]?.[hero.x] === undefined
    ) {
      continue;
    }
    const snapshot = input.readHero(hero, hero.owner);
    rememberedHeroes.set(snapshot.id, {
      hero: snapshot,
      seenDay: rememberedDay(saved.data.seenDay, day),
    });
  }
  return {
    exploredTerrain,
    rememberedObjects: [...rememberedObjects.values()],
    rememberedHeroes: [...rememberedHeroes.values()],
  };
}
