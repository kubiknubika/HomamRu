/** Выбор навыка компьютера по пользе для текущей армии, магии и карты (42-opponent.md). */
import { armyValue, priceOf } from "./army.ts";
import { FORTIFICATIONS } from "./battle/siege.ts";
import { ARMY_LUCK, ARMY_MORALE } from "./hero.ts";
import { learnableSpells, maxMana } from "./magic.ts";
import { isMapSpell } from "./mapSpells.ts";
import { movementFor } from "./heroIds.ts";
import {
  archeryPercent,
  armorerPercent,
  ballisticsShots,
  battleLuckOf,
  battleMoraleOf,
  estatesGold,
  learningPercent,
  masteryOf,
  manaPerDay,
  offencePercent,
  sorceryPercent,
  withSkill,
} from "./skills.ts";
import type { SkillId } from "./skills.ts";
import type { GameState, HeroState } from "./types.ts";
import type { SpellDefinition } from "./spells.ts";

/** Ожидаемые будущие бои и дни учитываются только как шкала оценки ИИ, не как правила игры. */
const EXPECTED_BATTLES = 3;
const EXPECTED_DAYS = 30;
const GOLD_PER_SCORE_POINT = 100;
const BATTLE_VALUE_PER_SCORE_POINT = 100;
const PERCENT = 100;
const LOGISTICS_SCORE_PER_TENTH = 50;

interface SpellInventory {
  readonly known: readonly SpellDefinition[];
  readonly learnable: readonly SpellDefinition[];
}

function projected(hero: HeroState, skill: SkillId): HeroState {
  return { ...hero, skills: withSkill(hero.skills, skill) };
}

/** Учитываем лишь боевую магию: компьютер пока не использует заклинания карты. */
function spellInventory(state: GameState, hero: HeroState): SpellInventory {
  const knownIds = new Set(hero.spells);
  const learnableIds = new Set<string>();
  for (const object of state.objects) {
    if (object.type !== "town" || object.owner !== hero.owner) {
      continue;
    }
    for (const id of learnableSpells(state, hero, object)) {
      if (!knownIds.has(id)) {
        learnableIds.add(id);
      }
    }
  }
  const known = state.spells.filter((spell) => knownIds.has(spell.id) && !isMapSpell(spell));
  const learnable = state.spells.filter(
    (spell) => learnableIds.has(spell.id) && !isMapSpell(spell),
  );
  return { known, learnable };
}

/** Оценка ценности доступного боевого заклинания в условных очках ИИ. */
function spellWeight(spell: SpellDefinition): number {
  switch (spell.effect) {
    case "damage":
    case "blind":
    case "hypnosis":
    case "berserk":
    case "resurrect":
    case "clone":
    case "earthquake":
    case "teleport":
      return 12;
    case "heal":
    case "dispel":
    case "prayer":
    case "speed":
    case "speedPercent":
    case "forceField":
    case "quicksand":
    case "mine":
    case "fireWall":
      return 8;
    default:
      return 6;
  }
}

function armyValueOfRanged(state: GameState, hero: HeroState): number {
  return hero.army.reduce((total, stack) => {
    const creature = state.creatures.find((candidate) => candidate.id === stack.creature);
    return (
      total +
      (creature !== undefined && creature.shots > 0
        ? priceOf(state, stack.creature) * stack.count
        : 0)
    );
  }, 0);
}

function armyValueOfMelee(state: GameState, hero: HeroState): number {
  return hero.army.reduce((total, stack) => {
    const creature = state.creatures.find((candidate) => candidate.id === stack.creature);
    const value = priceOf(state, stack.creature) * stack.count;
    return total + (creature !== undefined && creature.shots > 0 ? Math.floor(value / 2) : value);
  }, 0);
}

function battleSkillScore(army: number, bonusPercent: number): number {
  return Math.floor(
    (army * bonusPercent * EXPECTED_BATTLES) / (PERCENT * BATTLE_VALUE_PER_SCORE_POINT),
  );
}

function schoolScore(hero: HeroState, next: HeroState, inventory: SpellInventory): number {
  let score = 0;
  for (const spell of inventory.known) {
    const before = masteryOf(hero, spell);
    const after = masteryOf(next, spell);
    if (after > before) {
      score += spellWeight(spell) * (after - before);
      if (spell.expertMass && after === 3 && before < 3) {
        score += 10;
      }
    }
  }
  for (const spell of inventory.learnable) {
    const before = masteryOf(hero, spell);
    const after = masteryOf(next, spell);
    if (after > before) {
      score += Math.floor((spellWeight(spell) * (after - before)) / 2);
      if (spell.expertMass && after === 3 && before < 3) {
        score += 5;
      }
    }
  }
  return score;
}

function wisdomScore(state: GameState, hero: HeroState, next: HeroState): number {
  const before = spellInventory(state, hero);
  const alreadyAvailable = new Set([...before.known, ...before.learnable].map((spell) => spell.id));
  const after = spellInventory(state, next);
  return after.learnable.reduce(
    (score, spell) => score + (alreadyAvailable.has(spell.id) ? 0 : spellWeight(spell)),
    0,
  );
}

function magicUsage(inventory: SpellInventory): number {
  return Math.min(5, inventory.known.length + Math.ceil(inventory.learnable.length / 2));
}

function scoreSkill(state: GameState, hero: HeroState, skill: SkillId): number {
  const next = projected(hero, skill);
  const inventory = spellInventory(state, hero);
  const usableSpellCount = magicUsage(inventory);
  const army = armyValue(state, hero.army);
  switch (skill) {
    case "logistics":
      return (
        ((movementFor(next.skills) - movementFor(hero.skills)) / 100) * LOGISTICS_SCORE_PER_TENTH
      );
    case "estates": {
      const days =
        state.map.daysLimit === undefined
          ? EXPECTED_DAYS
          : Math.min(EXPECTED_DAYS, Math.max(0, state.map.daysLimit - state.day + 1));
      const addedGold = estatesGold(next) - estatesGold(hero);
      return Math.floor((addedGold * days) / GOLD_PER_SCORE_POINT);
    }
    case "offence":
      return battleSkillScore(
        armyValueOfMelee(state, hero),
        offencePercent(next) - offencePercent(hero),
      );
    case "armorer":
      return battleSkillScore(army, armorerPercent(next) - armorerPercent(hero));
    case "archery":
      return battleSkillScore(
        armyValueOfRanged(state, hero),
        archeryPercent(next) - archeryPercent(hero),
      );
    case "luck":
      return Math.floor(
        (army *
          (battleLuckOf(ARMY_LUCK, next) - battleLuckOf(ARMY_LUCK, hero)) *
          EXPECTED_BATTLES) /
          1000,
      );
    case "leadership":
      return Math.floor(
        (army *
          (battleMoraleOf(ARMY_MORALE, next) - battleMoraleOf(ARMY_MORALE, hero)) *
          EXPECTED_BATTLES) /
          1000,
      );
    case "learning":
      return Math.floor(
        ((learningPercent(next) - learningPercent(hero)) * Math.max(1, 12 - hero.level)) / 3,
      );
    case "ballistics": {
      const sieges = state.objects.filter(
        (object) =>
          object.type === "town" &&
          FORTIFICATIONS.some((fortification) => object.buildings.includes(fortification)),
      ).length;
      return (ballisticsShots(next) - ballisticsShots(hero)) * sieges * 20;
    }
    case "wisdom":
      return wisdomScore(state, hero, next);
    case "mysticism":
      return (manaPerDay(next) - manaPerDay(hero)) * usableSpellCount * 4;
    case "intelligence":
      return (maxMana(next) - maxMana(hero)) * usableSpellCount;
    case "sorcery": {
      const damageSpells =
        inventory.known.filter((spell) => spell.effect === "damage").length * 2 +
        inventory.learnable.filter((spell) => spell.effect === "damage").length;
      return Math.floor(((sorceryPercent(next) - sorceryPercent(hero)) * damageSpells) / 2);
    }
    case "fire-magic":
    case "water-magic":
    case "earth-magic":
    case "air-magic":
      return schoolScore(hero, next, inventory);
    default:
      return 0;
  }
}

/** Выбирает лучший из предложенных навыков; равенство разрешается по ID, не по порядку предложения. */
export function opponentSkillChoice(state: GameState, hero: HeroState): SkillId | undefined {
  return hero.skillOffer
    .map((skill) => ({ skill, score: scoreSkill(state, hero, skill) }))
    .toSorted(
      (a, b) => b.score - a.score || (a.skill < b.skill ? -1 : a.skill > b.skill ? 1 : 0),
    )[0]?.skill;
}
