import { describe, expect, it } from "vitest";
import { ALL_SPELLS } from "../spellKit.ts";
import { chooseBattleCommand } from "./ai.ts";
import { conjure, mage } from "./castKit.ts";
import { army, stack, startBattle, turnOf, withStacks } from "./testkit.ts";

describe("ожидаемый урон компьютера с действующими заклинаниями", () => {
  it("учитывает воздушный щит цели при выстреле для разных численностей", () => {
    for (const count of [5, 10, 20, 30]) {
      const started = startBattle(
        army([`slinger:${count}`]),
        army(["militia:30", "militia:30"], { hero: mage(2, 100, ALL_SPELLS) }),
      ).state;
      const placed = withStacks(started, { b1: { col: 14, row: 4 }, b2: { col: 14, row: 6 } });
      const state = turnOf(conjure(placed, 1, "air-shield", "b1").state, "a1");
      expect(chooseBattleCommand(state)).toEqual({ type: "battleShoot", side: 0, target: "b2" });
    }
  });

  it("учитывает щит цели при ближнем ударе", () => {
    const started = startBattle(
      army(["falcon:5"]),
      army(["militia:30", "militia:30"], { hero: mage(2, 100, ALL_SPELLS) }),
    ).state;
    const placed = withStacks(started, { b1: { col: 3, row: 4 }, b2: { col: 3, row: 6 } });
    const state = turnOf(conjure(placed, 1, "shield", "b1").state, "a1");
    expect(chooseBattleCommand(state)).toMatchObject({ type: "battleAttack", target: "b2" });
  });

  it("учитывает благословение атакующего до ограничения здоровьем цели", () => {
    const started = startBattle(
      army(["slinger:20"], { hero: mage(2, 100, ALL_SPELLS) }),
      army(["militia:30", "militia:2"]),
    ).state;
    const placed = turnOf(
      withStacks(started, {
        b1: { col: 14, row: 4, creature: { ...stack(started, "b1").creature, defense: 10 } },
        b2: { col: 14, row: 6 },
      }),
      "a1",
    );
    // Без благословения: 43 против 48 после ограничения здоровьем.
    const noCast = {
      ...placed,
      sides: [{ ...placed.sides[0], cast: true }, placed.sides[1]] as const,
    };
    expect(chooseBattleCommand(noCast)).toMatchObject({ type: "battleShoot", target: "b2" });
    // Благословение: 70 против 48 после ограничения.
    const blessed = conjure(placed, 0, "bless", "a1").state;
    expect(chooseBattleCommand(blessed)).toMatchObject({ type: "battleShoot", target: "b1" });
  });

  it("учитывает навык стрельбы до ограничения здоровьем", () => {
    const started = startBattle(
      army(["slinger:20"], { hero: { attack: 0, defense: 0, archery: 30 } }),
      army(["militia:30", "militia:2"]),
    ).state;
    const state = turnOf(
      withStacks(started, {
        b1: { col: 14, row: 4, creature: { ...stack(started, "b1").creature, defense: 10 } },
        b2: { col: 14, row: 6 },
      }),
      "a1",
    );
    // 56 против 48 после ограничения, без навыка было бы 43 против 48.
    expect(chooseBattleCommand(state)).toMatchObject({ type: "battleShoot", target: "b1" });
  });

  it("учитывает навык защиты до ограничения здоровьем", () => {
    const started = startBattle(
      army(["slinger:20"]),
      army(["militia:2", "militia:30"], { hero: { attack: 0, defense: 0, armorer: 30 } }),
    ).state;
    const state = turnOf(
      withStacks(started, {
        b1: { col: 14, row: 4, firstHealth: 6 },
        b2: { col: 14, row: 6, creature: { ...stack(started, "b2").creature, defense: 10 } },
      }),
      "a1",
    );
    // 35 против 30; без навыка 36 после ограничения против 43.
    expect(chooseBattleCommand(state)).toMatchObject({ type: "battleShoot", target: "b1" });
  });

  it("при минимальной одинаковой оценке сохраняет порядок целей", () => {
    const started = startBattle(
      army(["slinger:1"]),
      army(["militia:30", "militia:30"], { hero: mage(2, 100, ALL_SPELLS) }),
    ).state;
    const placed = withStacks(started, {
      b1: { col: 14, row: 4, creature: { ...stack(started, "b1").creature, defense: 33 } },
      b2: { col: 14, row: 6, creature: { ...stack(started, "b2").creature, defense: 33 } },
    });
    const state = turnOf(conjure(placed, 1, "air-shield", "b1").state, "a1");
    // Обе оценки равны минимальной единице.
    expect(chooseBattleCommand(state)).toEqual({ type: "battleShoot", side: 0, target: "b1" });
  });
});
