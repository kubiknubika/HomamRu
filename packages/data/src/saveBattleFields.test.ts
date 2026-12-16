// Параметры шага 3.2 в сохранении: docs/mechanics/04-save.md и 23-map-battle.md.
import { applyCommand, createGame } from "@homamru/core";
import { CONTENT } from "@homamru/core/testkit";
import { describe, expect, it } from "vitest";
import { readTestState as readState } from "./testkit.ts";
import { apply, newGame, TO_ZONE } from "./saveBattleKit.ts";

describe("состав и прочность сохранённого боя", () => {
  it("осада сохраняется целиком; запись боя без осады читается как бой без стены", () => {
    const created = createGame(
      {
        id: "s",
        name: "Осада",
        terrain: Array.from({ length: 8 }, () => "........"),
        players: [
          { hero: { x: 1, y: 1, army: [{ creature: "militia", count: 50 }] } },
          { hero: { x: 6, y: 6, army: [{ creature: "militia", count: 1 }] }, kind: "computer" },
        ],
        objects: [
          {
            type: "town",
            x: 3,
            y: 1,
            owner: 1,
            buildings: ["tavern", "fort", "citadel"],
            garrison: [{ creature: "militia", count: 5 }],
          },
        ],
      },
      3,
      CONTENT,
    );
    if (!created.ok) {
      throw new Error("Партия не создана.");
    }
    const entered = apply(created.state, TO_ZONE);
    expect(entered.battle?.state.siege?.moat).toBe(true);
    expect(readState(entered)?.battle).toEqual(entered.battle);
    const guarded = apply(newGame([{ creature: "militia", count: 12 }], 14), TO_ZONE);
    const { siege: _siege, ...old } = guarded.battle?.state ?? { siege: null };
    expect(readState({ ...guarded, battle: { ...guarded.battle, state: old } })?.battle).toEqual(
      guarded.battle,
    );
  });

  it("постройки заклинаний сохраняются; запись боя без них читается как бой без построек", () => {
    const guarded = apply(newGame([{ creature: "militia", count: 12 }], 14), TO_ZONE);
    const battle = guarded.battle;
    if (battle === null) {
      throw new Error("Боя нет.");
    }
    const field = {
      kind: "forceField" as const,
      cells: [{ col: 7, row: 5 }],
      side: 0 as const,
      rounds: 2,
    };
    const built = {
      ...guarded,
      battle: { ...battle, state: { ...battle.state, fields: [field] } },
    };
    expect(readState(built)?.battle?.state.fields).toEqual([field]);
    const { fields: _fields, ...old } = battle.state;
    expect(readState({ ...guarded, battle: { ...battle, state: old } })?.battle).toEqual(battle);
  });

  it("бой, который не читается или относится к пропавшему охраннику, убирается", () => {
    const entered = apply(newGame([{ creature: "militia", count: 12 }], 14), TO_ZONE);
    expect(readState(entered)?.battle).toEqual(entered.battle);
    const broken = { ...entered.battle, state: { ...entered.battle?.state, round: "третий" } };
    expect(readState({ ...entered, battle: broken })?.battle).toBeNull();
    expect(readState({ ...entered, battle: { ...entered.battle, spell: 1 } })?.battle).toBeNull();
    expect(readState({ ...entered, objects: [] })?.battle).toBeNull();
    expect(
      readState({ ...entered, heroes: [{ ...entered.heroes[0], id: "Z" }] })?.battle,
    ).toBeNull();
    // Армия героя или число охранника разошлись с боем — конец боя на карту не перенести.
    const [hero] = entered.heroes;
    const thinner = { ...hero, army: [{ creature: "militia", count: 11 }] };
    expect(readState({ ...entered, heroes: [thinner] })?.battle).toBeNull();
    const [guard] = entered.objects;
    expect(
      readState({ ...entered, objects: [{ ...guard, count: 15, power: 15_000 }] })?.battle,
    ).toBeNull();
    // Без боя партия продолжается с карты: герой стоит в зоне охранника и может ходить.
    const state = readState({ ...entered, battle: 5 });
    expect(
      state === null ? null : applyCommand(state, { type: "endTurn", player: 0 }),
    ).toMatchObject({ ok: true });
  });
});
