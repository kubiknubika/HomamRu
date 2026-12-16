// Компьютер выбирает полезнейшее из предложенных навыков, не завися от их порядка.
import { describe, expect, it } from "vitest";
import { chooseMapCommand } from "./opponent.ts";
import { army, duel, end, enemyTown, HOME, run } from "./duelKit.ts";
import { ALL_SPELLS } from "./testkit.ts";
import { SKILL_IDS } from "./skills.ts";
import type { HeroSkill, SkillId } from "./skills.ts";
import type { GameState } from "./types.ts";

function offer(
  skills: readonly SkillId[],
  computerArmy = army("militia:10"),
  learned: readonly HeroSkill[] = [],
  spells: readonly string[] = [],
): GameState {
  const next = run(duel([HOME, enemyTown()], undefined, computerArmy), end(0));
  return {
    ...next,
    heroes: next.heroes.map((hero) =>
      hero.owner === 1
        ? { ...hero, skills: learned, skillOffer: skills, spells, book: spells.length > 0 }
        : hero,
    ),
  };
}

function withoutFortifications(state: GameState): GameState {
  const forts = ["fort", "citadel", "castle"];
  return {
    ...state,
    objects: state.objects.map((object) =>
      object.type === "town"
        ? { ...object, buildings: object.buildings.filter((building) => !forts.includes(building)) }
        : object,
    ),
  };
}

function withGuildSpell(state: GameState, spell: string): GameState {
  const open = withoutFortifications(state);
  return {
    ...open,
    spells: ALL_SPELLS,
    objects: open.objects.map((object) =>
      object.type === "town" && object.owner === 1
        ? { ...object, buildings: [...object.buildings, "mage-guild-3"], spells: [spell] }
        : object,
    ),
  };
}

describe("выбор навыка компьютером", () => {
  it("обрабатывает каждый навык из действующего набора", () => {
    for (const skill of SKILL_IDS) {
      expect(chooseMapCommand(offer([skill]))).toMatchObject({ type: "chooseSkill", skill });
    }
  });

  it("берёт более полезное широкое улучшение, а не первое предложение и не меняет жребий", () => {
    const first = offer(["ballistics", "logistics"]);
    const reversed = offer(["logistics", "ballistics"]);
    const tied = offer(["wisdom", "mysticism"]);
    const reversedTie = offer(["mysticism", "wisdom"]);
    const rng = first.rng;

    expect(chooseMapCommand(first)).toMatchObject({ type: "chooseSkill", skill: "logistics" });
    expect(chooseMapCommand(reversed)).toMatchObject({ type: "chooseSkill", skill: "logistics" });
    expect(chooseMapCommand(tied)).toMatchObject({ type: "chooseSkill", skill: "mysticism" });
    expect(chooseMapCommand(reversedTie)).toMatchObject({
      type: "chooseSkill",
      skill: "mysticism",
    });
    expect(first.rng).toEqual(rng);
  });

  it("учитывает состав армии: стрельба для стрелков, нападение для ближнего боя", () => {
    const ranged = offer(["armorer", "archery"], army("slinger:100"));
    const melee = offer(["archery", "offence"], army("militia:100"));

    expect(chooseMapCommand(ranged)).toMatchObject({ type: "chooseSkill", skill: "archery" });
    expect(chooseMapCommand(melee)).toMatchObject({ type: "chooseSkill", skill: "offence" });
  });

  it("не повышает боевой дух выше предела и усиливает известную школу заклинания", () => {
    const moraleAtLimit = offer(["leadership", "luck"], army("militia:100"), [
      { id: "leadership", level: 2 },
    ]);
    const school = offer(["fire-magic", "water-magic"], army("militia:10"), [], ["cure"]);
    const expertSchool = offer(
      ["water-magic", "sorcery"],
      army("militia:10"),
      [{ id: "water-magic", level: 2 }],
      ["cure"],
    );

    expect(chooseMapCommand(moraleAtLimit)).toMatchObject({ type: "chooseSkill", skill: "luck" });
    expect(chooseMapCommand(school)).toMatchObject({ type: "chooseSkill", skill: "water-magic" });
    expect(chooseMapCommand(expertSchool)).toMatchObject({
      type: "chooseSkill",
      skill: "water-magic",
    });
  });

  it("сопоставляет доход с оставшимся сроком и берёт Мудрость, когда та открывает заклинание", () => {
    const early = offer(["estates", "learning"]);
    const late = { ...early, map: { ...early.map, daysLimit: early.day } };
    const wisdom = withGuildSpell(offer(["wisdom", "ballistics"]), "fireball");

    expect(chooseMapCommand(early)).toMatchObject({ type: "chooseSkill", skill: "estates" });
    expect(chooseMapCommand(late)).toMatchObject({ type: "chooseSkill", skill: "learning" });
    expect(chooseMapCommand(wisdom)).toMatchObject({ type: "chooseSkill", skill: "wisdom" });
  });

  it("ценит магическую поддержку и осадные навыки только при подходящем состоянии", () => {
    const mysticism = offer(["mysticism", "leadership"], army("militia:10"), [], ["cure"]);
    const intelligence = offer(["intelligence", "leadership"], army("militia:10"), [], ["cure"]);
    const sorcery = offer(["sorcery", "leadership"], army("militia:10"), [], ["magic-arrow"]);
    const ballistics = offer(["ballistics", "archery"], army("militia:10"));
    const noSiege = withoutFortifications(ballistics);
    const leadership = offer(["leadership", "archery"], army("militia:100"));

    expect(chooseMapCommand(mysticism)).toMatchObject({ type: "chooseSkill", skill: "mysticism" });
    expect(chooseMapCommand(intelligence)).toMatchObject({
      type: "chooseSkill",
      skill: "intelligence",
    });
    expect(chooseMapCommand(sorcery)).toMatchObject({ type: "chooseSkill", skill: "sorcery" });
    expect(chooseMapCommand(ballistics)).toMatchObject({
      type: "chooseSkill",
      skill: "ballistics",
    });
    expect(chooseMapCommand(noSiege)).toMatchObject({ type: "chooseSkill", skill: "archery" });
    expect(chooseMapCommand(leadership)).toMatchObject({
      type: "chooseSkill",
      skill: "leadership",
    });
  });
});
