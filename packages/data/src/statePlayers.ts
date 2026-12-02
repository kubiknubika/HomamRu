/**
 * Чтение сохранения: игроки и бой этапа 5 (docs/mechanics/40-two-players.md, 41-victory.md).
 */
import { TOWNLESS_DAYS } from "@homamru/core";
import type { ArmyStack, GameState, HeroState, MapBattle, ObjectState } from "@homamru/core";
import { DEFAULTS } from "./stateSchemas.ts";
import type { LooseState } from "./stateSchemas.ts";

/** Армия обороняющегося в идущем бою; `null` — такого боя быть не может. */
export function defenderArmy(
  battle: Pick<MapBattle, "heroId" | "guardId" | "defenderHeroId" | "townId">,
  heroes: readonly HeroState[],
  objects: readonly ObjectState[],
): readonly ArmyStack[] | null {
  const guard = objects.find((object) => object.id === battle.guardId);
  if (guard?.type === "guard") {
    return [{ creature: guard.creature, count: guard.count }];
  }
  const attacker = heroes.find((candidate) => candidate.id === battle.heroId);
  const hero = heroes.find((candidate) => candidate.id === battle.defenderHeroId);
  if (hero !== undefined) {
    return hero.owner === attacker?.owner ? null : hero.army;
  }
  const town = objects.find((object) => object.id === battle.townId);
  return town?.type === "town" && town.owner !== attacker?.owner ? town.garrison : null;
}

interface Fate {
  readonly eliminated: boolean;
  readonly townlessDays: number | null;
}

/**
 * Выбыл ли игрок и идёт ли у него отсчёт — так, чтобы запись не спорила с картой
 * (41-victory.md): у выбывшего нет ни героя, ни города; отсчёт есть только без города.
 */
export function readFate(
  saved: LooseState["players"][number] | undefined,
  id: number,
  heroes: readonly HeroState[],
  objects: readonly ObjectState[],
): Fate {
  const town = objects.some((object) => object.type === "town" && object.owner === id);
  const hero = heroes.some((candidate) => candidate.owner === id);
  const eliminated = saved?.eliminated === true && !town && !hero;
  const saved7 = saved?.townlessDays ?? null;
  if (eliminated) {
    // У выбывшего счётчик говорит только о причине: 7 — вышел срок, иначе пусто.
    return { eliminated, townlessDays: saved7 === TOWNLESS_DAYS ? TOWNLESS_DAYS : null };
  }
  // У играющего счётчик меньше срока: на седьмом ходу он бы выбыл.
  const counting = !town && saved7 !== null && saved7 < TOWNLESS_DAYS;
  return { eliminated, townlessDays: counting ? saved7 : null };
}

/** Победитель не выбыл; одиночная победа допустима только после срока карты. */
export function readOutcome(
  loose: LooseState,
  fates: readonly Fate[],
): Pick<GameState, "outcome" | "winner"> {
  if (loose.outcome !== "victory") {
    return { outcome: loose.outcome, winner: DEFAULTS.winner };
  }
  const { winner } = loose;
  const limit = loose.map.daysLimit;
  const soloVictory = fates.length === 1 && limit !== undefined && loose.day > limit;
  const valid =
    winner !== null && (fates.length > 1 || soloVictory) && fates[winner]?.eliminated === false;
  return valid ? { outcome: "victory", winner } : { outcome: DEFAULTS.outcome, winner: null };
}
