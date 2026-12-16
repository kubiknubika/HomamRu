// Сохранения других версий: docs/mechanics/04-save.md, раздел «Сохранения других версий».
import { STATE_VERSION } from "@homamru/core";
import { describe, expect, it } from "vitest";
import {
  decodeTestSave as decodeSave,
  FULL_STATE as FULL,
  readTestState as readState,
  TEST_DEFAULTS,
  TEST_TERRAIN as TERRAIN,
  withChecksumOf,
} from "./testkit.ts";

const NO_RESOURCES = { gold: 0, wood: 0, ore: 0, mercury: 0, sulfur: 0, crystal: 0, gems: 0 };

/** Начальные значения параметров героя, появившихся на шаге 3.2. */
const FRESH = {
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
  army: TEST_DEFAULTS.heroArmy,
  experience: 0,
  level: 1,
};

/** Начальные значения параметров состояния, появившихся на шаге 3.2. */
const NO_BATTLES = {
  creatures: TEST_DEFAULTS.creatures,
  buildings: TEST_DEFAULTS.buildings,
  heroKinds: TEST_DEFAULTS.heroes,
  spells: TEST_DEFAULTS.spells,
  tavern: TEST_DEFAULTS.tavern,
  opponent: TEST_DEFAULTS.opponent,
  battle: null,
  outcome: null,
  winner: null,
};

/** Запись с произвольным содержимым и верной контрольной суммой. */
function saveOf(record: unknown): string {
  return withChecksumOf(JSON.stringify(record));
}

function blankPlayer(id: number) {
  const fate = { kind: "human", eliminated: false, townlessDays: null } as const;
  return { id, ...fate, resources: NO_RESOURCES, tavern: [] };
}

function fullyKnownMapKnowledge(
  terrain: readonly string[],
  day: number,
  objects: readonly unknown[],
  heroes: readonly { owner: number }[],
  player: number,
) {
  return {
    exploredTerrain: [...terrain],
    rememberedObjects: objects.map((object) => ({ object, seenDay: day })),
    rememberedHeroes: heroes
      .filter((hero) => hero.owner !== player)
      .map((hero) => ({ hero, seenDay: day })),
  };
}

describe("чего в записи нет — берётся начальное значение", () => {
  it("состояние этой версии читается без изменений", () => {
    expect(readState(FULL)).toEqual(FULL);
  });

  it("старое состояние с точками и преградами остаётся тем же после обновления версии", () => {
    const legacy = { ...FULL, version: 14 };
    expect(readState(legacy)).toMatchObject({ version: STATE_VERSION, map: { terrain: TERRAIN } });
  });

  it("сохраняет известные символы дороги и трудной местности", () => {
    const terrain = [".=~.", ".#..", "....", "...."];
    const state = readState({ ...FULL, map: { ...FULL.map, terrain } });
    expect(state?.map.terrain).toEqual(terrain);
  });

  it("если обычной земли нет, запасная клетка героя выбирается на проходимой местности", () => {
    const state = readState({ map: { terrain: ["#=~#", "####", "....", "...."] } });
    expect(state?.heroes[0]).toMatchObject({ x: 1, y: 0 });
  });

  it("запись, где есть только местность: всё остальное — из таблицы", () => {
    // Стартовых клеток в записи нет, поэтому герой встаёт на первую клетку земли.
    expect(readState({ map: { terrain: ["#...", "....", "....", "...."] } })).toEqual({
      version: STATE_VERSION,
      rng: { s: 0 },
      map: {
        id: "unknown",
        name: "Без названия",
        width: 4,
        height: 4,
        terrain: ["#...", "....", "....", "...."],
        starts: [],
      },
      players: [
        {
          ...blankPlayer(0),
          mapKnowledge: fullyKnownMapKnowledge(
            ["#...", "....", "....", "...."],
            1,
            [],
            [{ owner: 0 }],
            0,
          ),
        },
      ],
      heroes: [{ id: "A", owner: 0, x: 1, y: 0, movement: 1000, ...FRESH }],
      objects: [],
      day: 1,
      currentPlayer: 0,
      ...NO_BATTLES,
    });
  });

  it("герой без клетки или вне карты встаёт на стартовую клетку своего игрока", () => {
    const state = readState({
      ...FULL,
      heroes: [
        { id: "A", owner: 0, movement: 500 },
        { id: "B", owner: 1, x: 40, y: 1, movement: 600 },
      ],
    });
    expect(state?.heroes).toEqual([
      { id: "A", owner: 0, x: 0, y: 3, movement: 500, ...FRESH },
      { id: "B", owner: 1, x: 3, y: 0, movement: 600, ...FRESH },
    ]);
  });

  it("списка героев нет — каждому игроку герой на его стартовой клетке", () => {
    for (const heroes of [undefined, [], "герои"]) {
      expect(readState({ ...FULL, heroes })?.heroes).toEqual([
        { id: "A", owner: 0, x: 0, y: 3, movement: 1000, ...FRESH },
        { id: "B", owner: 1, x: 3, y: 0, movement: 1000, ...FRESH },
      ]);
    }
  });

  it("стартовая клетка вне карты или на преграде заменяется первой клеткой земли", () => {
    const map = {
      ...FULL.map,
      starts: [
        { x: 1, y: 1 },
        { x: 9, y: 9 },
        { x: 2, y: 2 },
        { x: 3, y: 3 },
        { x: 2, y: 3 },
      ],
    };
    // Первые четыре клетки сохраняются или исправляются; пятая лишняя.
    expect(readState({ ...FULL, map })?.map.starts).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ]);
  });

  it("сохранение первой версии состояния (без ресурсов и объектов) загружается", () => {
    // Так выглядело состояние до шага 3.1.
    const old = {
      version: 1,
      rng: { s: 42 },
      map: { id: "m", name: "Карта", width: 4, height: 4, terrain: TERRAIN },
      players: [{ id: 0 }, { id: 1 }],
      heroes: [
        { id: "A", owner: 0, x: 0, y: 0, movement: 800 },
        { id: "B", owner: 1, x: 3, y: 3, movement: 1000 },
      ],
      day: 3,
      currentPlayer: 0,
    };
    const commands = [{ type: "endTurn", player: 0 }];
    const text = saveOf({
      format: 1,
      stateVersion: 1,
      seq: 12,
      gameVersion: "0.1.0",
      initial: old,
      commands,
      state: old,
    });
    const heroes = old.heroes.map((hero) => ({ ...hero, ...FRESH }));
    const players = [0, 1].map((id) => ({
      ...blankPlayer(id),
      mapKnowledge: fullyKnownMapKnowledge(TERRAIN, 3, [], heroes, id),
    }));
    const state = {
      ...old,
      version: STATE_VERSION,
      map: { ...old.map, starts: [] },
      players,
      heroes,
      objects: [],
      ...NO_BATTLES,
    };
    expect(decodeSave(text)).toEqual({
      kind: "ok",
      // История сброшена: повтор старых команд к дополненному состоянию уже не относится.
      record: { seq: 12, gameVersion: "0.1.0", initial: state, commands: [], state, adapted: true },
    });
  });

  it("нечитаемое значение заменяется начальным", () => {
    const state = readState({
      ...FULL,
      rng: { s: -1 },
      players: [
        {
          id: 5,
          kind: "human",
          eliminated: false,
          townlessDays: null,
          resources: { gold: "много", wood: -2, ore: 1.5 },
        },
        "игрок",
      ],
      heroes: [{ x: 0, y: 0, movement: -5, owner: 9 }, { x: 3, y: 3, id: 7 }, "герой"],
      objects: [{ id: "o3", type: "mine", x: 0, y: 2, kind: "sawmill", owner: 9 }],
      day: 0,
      currentPlayer: 5,
    });
    // Третья запись героя вовсе не читается и убирается.
    expect(state?.heroes).toHaveLength(2);
    expect(state).toMatchObject({
      rng: { s: 0 },
      players: [blankPlayer(0), blankPlayer(1)],
      heroes: [
        { id: "A", owner: 0, x: 0, y: 0, movement: 1000 },
        { id: "B", owner: 1, x: 3, y: 3, movement: 1000 },
      ],
      objects: [{ id: "o3", owner: null }],
      day: 1,
      currentPlayer: 0,
    });
  });

  // Шаг 7.7: строки таблицы 04-save.md про навыки, предложение навыков и отметки «на день».
  it("нечитаемые навыки, предложение навыков и отметки «Видений» и «Маскировки» — начальные", () => {
    const state = readState({
      ...FULL,
      heroes: FULL.heroes.map((hero, index) => ({
        ...hero,
        skills:
          index === 0
            ? [
                { id: "wisdom", level: 3 },
                { id: "wisdom", level: 1 },
                // «Навигация» — навык Heroes 3, которого у нас нет (65-hero-skills.md).
                { id: "navigation", level: 1 },
                { id: "air-magic", level: 4 },
                "навык",
              ]
            : ["wisdom"],
        skillOffer: ["air-magic", "air-magic", "unknown", 7],
        skillsOwed: -1,
        visions: 9,
        disguise: "незаметность",
      })),
    });
    expect(state?.heroes[0]?.skills).toEqual([{ id: "wisdom", level: 3 }]);
    expect(state?.heroes[0]?.skillOffer).toEqual(["air-magic"]);
    expect(state?.heroes[0]?.skillsOwed).toBe(0);
    expect(state?.heroes[0]?.visions).toBe(0);
    expect(state?.heroes[0]?.disguise).toBe(0);
    // Строка незнакомого навыка без других полей не делает героя нечитаемым.
    expect(state?.heroes[1]?.skills).toEqual([]);
  });

  it("игроков дописывается столько, сколько нужно героям и шахтам", () => {
    const state = readState({
      map: { terrain: TERRAIN },
      heroes: [{ x: 0, y: 0 }],
      objects: [{ id: "o1", type: "mine", x: 2, y: 2, kind: "ore-pit", owner: 1 }],
    });
    const mine = { id: "o1", type: "mine", x: 2, y: 2, kind: "ore-pit", owner: 1 };
    expect(state?.players).toHaveLength(2);
    expect(state?.players).toMatchObject([blankPlayer(0), blankPlayer(1)]);
    for (const player of state?.players ?? []) {
      expect(player.mapKnowledge?.exploredTerrain).toEqual(TERRAIN);
      expect(player.mapKnowledge?.rememberedObjects).toEqual([{ object: mine, seenDay: 1 }]);
    }
    expect(state?.players[0]?.mapKnowledge?.rememberedHeroes).toEqual([]);
    expect(state?.players[1]?.mapKnowledge?.rememberedHeroes).toEqual([
      { hero: state?.heroes[0], seenDay: 1 },
    ]);
  });
});

describe("без чего партию не продолжить — сохранение повреждено", () => {
  const cases: [string, unknown][] = [
    ["нет состояния", undefined],
    ["нет карты", { ...FULL, map: undefined }],
    ["нет местности", { ...FULL, map: { id: "m" } }],
    ["пустая местность", { ...FULL, map: { terrain: [] } }],
    ["строки местности разной длины", { ...FULL, map: { terrain: ["....", "..."] } }],
    ["на карте нет ни клетки земли", { ...FULL, map: { terrain: ["##", "##"] } }],
    ["состояние — не объект", "state"],
  ];

  it.each(cases)("%s", (_, state) => {
    expect(readState(state)).toBeNull();
    expect(decodeSave(saveOf({ seq: 1, state }))).toEqual({ kind: "corrupt" });
  });
});
