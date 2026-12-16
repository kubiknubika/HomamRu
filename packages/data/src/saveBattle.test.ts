// Параметры шага 3.2 в сохранении: docs/mechanics/04-save.md и 23-map-battle.md.
import { playBattleOut, replay, STATE_VERSION } from "@homamru/core";
import { BUILDINGS, CONTENT, CREATURES, HEROES, OPPONENT, TAVERN } from "@homamru/core/testkit";
import { describe, expect, it } from "vitest";
import { encodeSave, verifySave } from "./save.ts";
import {
  decodeTestSave as decodeSave,
  FULL_STATE as FULL,
  readTestState as readState,
  TEST_DEFAULTS,
  withChecksumOf,
} from "./testkit.ts";

import { apply, newGame, TO_ZONE } from "./saveBattleKit.ts";

describe("сохранение посреди боя", () => {
  const initial = newGame(
    [
      { creature: "militia", count: 12 },
      { creature: "slinger", count: 6 },
    ],
    14,
  );
  const entered = apply(initial, TO_ZONE);
  const all = playBattleOut(entered);
  // Сохраняем после каждой команды боя и продолжаем с загруженного.
  it("после любой команды боя запись загружается без изменений и бой доигрывается так же", () => {
    expect(all.commands.length).toBeGreaterThan(5);
    let state = entered;
    for (const [index, command] of all.commands.entries()) {
      const commands = [TO_ZONE, ...all.commands.slice(0, index)];
      const body = { gameVersion: "test", initial, commands, state };
      expect(verifySave(body)).toBe(true);
      const loaded = decodeSave(encodeSave(body, index));
      expect(loaded).toEqual({ kind: "ok", record: { ...body, seq: index, adapted: false } });
      const record = loaded.kind === "ok" ? loaded.record : undefined;
      // Остаток команд, применённый к загруженному состоянию, приводит к тому же концу.
      const rest = replay(record?.state ?? state, all.commands.slice(index));
      expect(rest.ok ? rest.state : null).toEqual(all.state);
      state = apply(state, command);
    }
    expect(state).toEqual(all.state);
  });

  it("поднятые на время и клон в записи сохраняются (71-spells-life.md)", () => {
    const battle = entered.battle;
    const first = battle?.state.stacks[0];
    if (battle === null || battle === undefined || first === undefined) {
      throw new Error("боя нет");
    }
    const clone = { ...first, id: `${first.id}c`, col: first.col + 1, cloneOf: first.id };
    const stacks = [{ ...first, raised: 2 }, ...battle.state.stacks.slice(1), clone];
    const state = { ...entered, battle: { ...battle, state: { ...battle.state, stacks } } };
    expect(readState(state)).toEqual(state);
  });

  it("запись после поражения загружается: героя нет, партия окончена", () => {
    const lost = playBattleOut(apply(newGame([{ creature: "militia", count: 2 }], 300), TO_ZONE));
    expect(lost.state.outcome).toBe("defeat");
    expect(readState(lost.state)).toEqual(lost.state);
    expect(readState(lost.state)?.heroes).toEqual([]);
  });
});

describe("параметры шага 3.2: чего нет — начальное, чего игра не знает — убирается", () => {
  it("сохранение шага 3.1 (вторая версия состояния) загружается как нынешняя", () => {
    // Так выглядело состояние до шага 3.2: у героя нет армии, нет существ, боя и итога.
    const old = {
      version: 2,
      rng: FULL.rng,
      map: FULL.map,
      players: FULL.players.map((player) => ({
        id: player.id,
        kind: player.kind,
        eliminated: player.eliminated,
        townlessDays: player.townlessDays,
        resources: player.resources,
        tavern: player.tavern,
      })),
      heroes: [{ id: "A", owner: 0, x: 0, y: 0, movement: 359 }],
      objects: FULL.objects.slice(0, 2),
      day: 9,
      currentPlayer: 1,
    };
    const text = withChecksumOf(
      JSON.stringify({
        format: 1,
        stateVersion: 2,
        seq: 4,
        gameVersion: "0.2.0",
        initial: old,
        commands: [],
        state: old,
      }),
    );
    const heroes = [
      {
        ...old.heroes[0],
        kind: "ratibor",
        name: "Ратибор",
        attack: 0,
        defense: 0,
        spellPower: 1,
        knowledge: 1,
        mana: 10,
        book: false,
        spells: [],
        skills: [],
        skillOffer: [],
        skillsOwed: 0,
        visions: 0,
        disguise: 0,
        army: [{ creature: "militia", count: 10 }],
        experience: 0,
        level: 1,
      },
    ];
    const objects = FULL.objects.slice(0, 2);
    const players = FULL.players.map((player) => ({
      ...player,
      // Города в записи нет — нет и таверны.
      tavern: [],
      mapKnowledge: {
        exploredTerrain: [...FULL.map.terrain],
        rememberedObjects: objects.map((object) => ({ object, seenDay: 9 })),
        rememberedHeroes: heroes
          .filter((hero) => hero.owner !== player.id)
          .map((hero) => ({ hero, seenDay: 9 })),
      },
    }));
    const state = {
      ...old,
      version: STATE_VERSION,
      players,
      heroes,
      objects,
      creatures: CREATURES,
      buildings: BUILDINGS,
      heroKinds: HEROES,
      spells: CONTENT.spells,
      tavern: TAVERN,
      opponent: OPPONENT,
      battle: null,
      outcome: null,
      winner: null,
    };
    expect(decodeSave(text)).toEqual({
      kind: "ok",
      record: { seq: 4, gameVersion: "0.2.0", initial: state, commands: [], state, adapted: true },
    });
  });

  it("армия: отряды незнакомых существ убираются; не осталось ни одного — начальная армия", () => {
    const [hero, other] = FULL.heroes;
    const dragons = { creature: "dragon", count: 2 };
    const state = readState({
      ...FULL,
      heroes: [
        { ...hero, army: [dragons, { creature: "falcon", count: 4 }, { creature: "militia" }] },
        { ...other, army: [dragons] },
      ],
    });
    expect(state?.heroes.map((item) => item.army)).toEqual([
      [{ creature: "falcon", count: 4 }],
      TEST_DEFAULTS.heroArmy,
    ]);
  });

  it("армия длиннее семи отрядов обрезается до семи", () => {
    const army = Array.from({ length: 9 }, (_, index) => ({
      creature: "militia",
      count: index + 1,
    }));
    const state = readState({ ...FULL, heroes: [{ ...FULL.heroes[0], army }] });
    expect(state?.heroes[0]?.army).toEqual(army.slice(0, 7));
  });

  it("уровень считается по опыту; нечитаемые атака, защита и опыт — начальные", () => {
    const [hero] = FULL.heroes;
    const state = readState({
      ...FULL,
      heroes: [
        { ...hero, experience: 3200, level: 1 },
        { ...hero, id: "B", owner: 1, attack: -1, defense: "много", experience: 1.5, level: 40 },
      ],
    });
    expect(state?.heroes).toMatchObject([
      { experience: 3200, level: 4 },
      { attack: 0, defense: 0, experience: 0, level: 1 },
    ]);
  });

  it("охранник из незнакомых существ или с числом вне 1–4000 убирается", () => {
    const [, , guard] = FULL.objects;
    const state = readState({
      ...FULL,
      objects: [
        { ...guard, id: "o5", x: 2, y: 2, creature: "dragon" },
        { ...guard, id: "o6", x: 2, y: 3, count: 0 },
        { ...guard, id: "o7", x: 1, y: 3, count: 4001 },
        guard,
      ],
    });
    expect(state?.objects).toEqual([guard]);
  });

  it("сила охранника, не сходящаяся с числом существ, заменяется числом × 1000", () => {
    const [, , guard] = FULL.objects;
    for (const power of [undefined, 5, 11_999, 13_000, "сила"]) {
      const state = readState({ ...FULL, objects: [{ ...guard, power }] });
      expect(state?.objects).toEqual([{ ...guard, power: 12_000 }]);
    }
    expect(readState({ ...FULL, objects: [{ ...guard, power: 12_999 }] })?.objects).toEqual([
      { ...guard, power: 12_999 },
    ]);
  });

  it("существа: записанные остаются как записаны, недостающие берутся из игры", () => {
    const [militia] = CREATURES;
    const changed = { ...militia, health: 99, wings: "нет" };
    const inverted = { ...militia, id: "odd", damageMin: 9, damageMax: 1 };
    const state = readState({ ...FULL, creatures: [changed, "существо", { id: "x" }, inverted] });
    // Свойства существа в партии — те, с которыми она началась; незнакомое поле убрано.
    expect(state?.creatures).toEqual([{ ...militia, health: 99 }, ...CREATURES.slice(1)]);
  });

  it("итог партии: нечитаемое значение — партия идёт", () => {
    expect(readState({ ...FULL, outcome: "victory" })?.outcome).toBeNull();
    expect(readState({ ...FULL, outcome: "defeat" })?.outcome).toBe("defeat");
  });
});
