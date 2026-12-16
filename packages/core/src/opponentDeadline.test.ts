// В конце партии отстающий ИИ может рискнуть при равной силе армий героев.
import { describe, expect, it } from "vitest";
import { army, duel, fullyKnownTo, put } from "./duelKit.ts";
import { NO_RESOURCES } from "./objects.ts";
import { chooseMapCommand as chooseMapCommandForState } from "./opponent.ts";
import type { GameState, MapObjectDefinition } from "./types.ts";

/** Полная память отделяет стратегические веса от тумана; ограничения видимости проверяются отдельно. */
const chooseMapCommand = (state: GameState) =>
  chooseMapCommandForState(fullyKnownTo(state, state.currentPlayer));

const mine: MapObjectDefinition = { type: "mine", x: 0, y: 1, kind: "sawmill" };
const enemyTown: MapObjectDefinition = {
  type: "town",
  x: 7,
  y: 7,
  owner: 1,
  buildings: ["tavern", "fort", "militia-yard"],
  garrison: army("militia:10"),
};

function position(): GameState {
  const state = duel([mine, enemyTown], army("militia:100"), army("militia:100"));
  return {
    ...state,
    day: 92,
    map: { ...state.map, daysLimit: 120 },
    players: state.players.map((player) => ({ ...player, resources: NO_RESOURCES })),
  };
}

const attack = { type: "moveHero", player: 0, heroId: "A", path: ["E", "E", "E", "E"] };
const mineMove = { type: "moveHero", player: 0, heroId: "A", path: ["S"] };

describe("риск перед сроком карты", () => {
  it("отстающий выбирает равного героя за 28 дней до срока, не шахту", () => {
    const state = position();
    const before = JSON.stringify(state);
    expect(chooseMapCommand(state)).toEqual(attack);
    expect(JSON.stringify(state)).toBe(before);
  });

  it("раньше четырёх недель или на карте без срока придерживается обычного перевеса", () => {
    const state = position();
    expect(chooseMapCommand({ ...state, day: 91 })).toEqual(mineMove);
    expect(chooseMapCommand({ ...state, map: { ...state.map, daysLimit: undefined } })).toEqual(
      mineMove,
    );
  });

  it("при равной сумме всех армий и гарнизонов лишний риск не нужен", () => {
    const state = position();
    const equal = {
      ...state,
      objects: state.objects.map((object) =>
        object.type === "town" ? { ...object, garrison: [] } : object,
      ),
    };
    expect(chooseMapCommand(equal)).toEqual(mineMove);
  });

  it("учитывает гарнизон защитника, если противник находится в городе", () => {
    const state = put(position(), "B", 7, 7);
    expect(chooseMapCommand(state)).toEqual(mineMove);
  });

  it("при обороне может напасть, если отстаёт по общей силе", () => {
    const base = duel(
      [mine, enemyTown, { type: "town", x: 0, y: 2, owner: 0, buildings: ["tavern", "fort"] }],
      army("militia:100"),
      army("militia:99"),
    );
    const state = {
      ...base,
      day: 92,
      map: { ...base.map, daysLimit: 120 },
      players: base.players.map((player) => ({ ...player, resources: NO_RESOURCES })),
    };
    const positioned = put(put(state, "A", 0, 2), "B", 4, 2);
    expect(chooseMapCommand(positioned)).toEqual(attack);
    expect(chooseMapCommand({ ...positioned, day: 91 })).toEqual({ type: "endTurn", player: 0 });
  });

  it("в последнюю неделю проверяет порог 99 % включительно, не раньше", () => {
    const state = position();
    const atStrength = (own: number, theirs: number) => ({
      ...state,
      heroes: state.heroes.map((hero) => ({
        ...hero,
        army: army(`militia:${hero.id === "A" ? own : theirs}`),
      })),
    });
    expect(chooseMapCommand({ ...atStrength(99, 100), day: 114 })).toEqual(attack);
    expect(chooseMapCommand({ ...atStrength(99, 100), day: 113 })).toEqual(mineMove);
    expect(chooseMapCommand({ ...atStrength(98, 100), day: 120 })).toEqual(mineMove);
    expect(chooseMapCommand({ ...atStrength(99, 100), day: 120 })).toEqual(attack);
    expect(chooseMapCommand({ ...atStrength(100, 100), day: 120 })).toEqual(attack);
    expect(chooseMapCommand({ ...atStrength(99, 110), day: 120 })).toEqual(mineMove);
  });

  it("порог сохраняется при масштабировании армий и не разрешает лишний риск при равенстве игроков", () => {
    const state = position();
    for (const scale of [1, 2, 5, 10]) {
      const scaled = (own: number) => ({
        ...state,
        day: 114,
        heroes: state.heroes.map((hero) => ({
          ...hero,
          army: army(`militia:${hero.id === "A" ? own : 100 * scale}`),
        })),
      });
      expect(chooseMapCommand(scaled(99 * scale))).toEqual(attack);
      expect(chooseMapCommand(scaled(99 * scale - 1))).toEqual(mineMove);
    }
    const equal: GameState = {
      ...state,
      day: 114,
      heroes: state.heroes.map((hero) =>
        hero.id === "A" ? { ...hero, army: army("militia:99") } : hero,
      ),
      objects: state.objects.map((object) =>
        object.type === "town" ? { ...object, garrison: [] } : object,
      ),
    };
    const ownedTown = state.objects.find((object) => object.type === "town");
    if (ownedTown === undefined) throw new Error("Нет города");
    const balanced = {
      ...equal,
      objects: equal.objects.concat({
        ...ownedTown,
        x: 0,
        y: 7,
        owner: 0,
        garrison: army("militia:1"),
      }),
    };
    expect(chooseMapCommand(balanced)).toEqual(mineMove);
  });

  it("на последней неделе учитывает гарнизон в городе защитника", () => {
    const state = position();
    const town = {
      ...state,
      day: 114,
      heroes: state.heroes.map((hero) =>
        hero.id === "B" ? { ...hero, army: army("militia:90") } : hero,
      ),
      objects: state.objects.map((object) =>
        object.type === "town" ? { ...object, x: 4, y: 0, garrison: army("militia:10") } : object,
      ),
    };
    // Герой слабее суммы армии и гарнизона на 1 %, допустима только граница 99 %.
    const atBoundary = {
      ...town,
      heroes: town.heroes.map((hero) =>
        hero.id === "A" ? { ...hero, army: army("militia:99") } : hero,
      ),
    };
    expect(chooseMapCommand(atBoundary)).toEqual(attack);
    const below = {
      ...atBoundary,
      heroes: atBoundary.heroes.map((hero) =>
        hero.id === "A" ? { ...hero, army: army("militia:98") } : hero,
      ),
    };
    expect(chooseMapCommand(below)).toEqual(mineMove);
  });

  it("не рискует героем, чья армия слабее армии противника", () => {
    const state = position();
    const stronger = {
      ...state,
      heroes: state.heroes.map((hero) =>
        hero.id === "B" ? { ...hero, army: army("militia:101") } : hero,
      ),
    };
    expect(chooseMapCommand(stronger)).toEqual(mineMove);
  });
});
