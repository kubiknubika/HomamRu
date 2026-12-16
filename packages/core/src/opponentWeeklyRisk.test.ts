// Компьютер замечает прирост противника до опасного конца недели.
import { describe, expect, it } from "vitest";
import { army, duel, fullyKnownTo, put } from "./duelKit.ts";
import { NO_RESOURCES } from "./objects.ts";
import { chooseMapCommand } from "./opponent.ts";
import type { GameState, MapObjectDefinition } from "./types.ts";

const home: MapObjectDefinition = {
  type: "town",
  x: 7,
  y: 4,
  owner: 0,
  buildings: ["tavern", "fort", "militia-yard"],
};
const risky: MapObjectDefinition = { type: "mine", x: 3, y: 4, kind: "sawmill" };
const safe: MapObjectDefinition = { type: "mine", x: 4, y: 7, kind: "ore-pit" };

function position(withSafe = false): GameState {
  const base = duel(
    withSafe ? [home, risky, safe] : [home, risky],
    army("militia:140"),
    army("militia:100"),
  );
  const positioned = put(
    put(
      {
        ...base,
        day: 7,
        currentPlayer: 1,
        map: {
          ...base.map,
          width: 20,
          height: 10,
          terrain: Array.from({ length: 10 }, () => ".".repeat(20)),
        },
        objects: base.objects.map((object) =>
          object.type === "town"
            ? { ...object, x: 15, available: [] }
            : object.type === "mine"
              ? {
                  ...object,
                  x: object.kind === "sawmill" ? 7 : 4,
                  y: object.kind === "sawmill" ? 4 : 9,
                }
              : object,
        ),
        players: base.players.map((player) => ({
          ...player,
          resources: { ...NO_RESOURCES, gold: player.id === 0 ? 20000 : 0 },
        })),
      },
      "A",
      15,
      4,
    ),
    "B",
    4,
    4,
  );
  const inSight = {
    ...positioned,
    heroes: positioned.heroes.map((hero) =>
      hero.id === "B"
        ? {
            ...hero,
            skills: [
              ...hero.skills.filter((skill) => skill.id !== "scouting"),
              { id: "scouting" as const, level: 1 as const },
            ],
          }
        : hero,
    ),
  };
  return fullyKnownTo(inSight, 1);
}

const riskyMove = { type: "moveHero", player: 1, heroId: "B", path: ["E", "E", "E"] };

describe("прирост армии врага на следующей неделе", () => {
  it("не заканчивает ход у противника, который завтра сможет нанять подкрепление", () => {
    const state = position();
    const before = JSON.stringify(state);
    expect(chooseMapCommand(state)).toEqual({ type: "endTurn", player: 1 });
    expect(JSON.stringify(state)).toBe(before);
  });

  it("вместо опасной ближайшей цели выбирает безопасную", () => {
    expect(chooseMapCommand(position(true))).toEqual({
      type: "moveHero",
      player: 1,
      heroId: "B",
      path: ["S", "S", "S", "S", "S"],
    });
  });

  it("без смены недели или денег на наём путь не запрещён", () => {
    const state = position();
    expect(chooseMapCommand({ ...state, day: 6 })).toEqual(riskyMove);
    expect(
      chooseMapCommand({
        ...state,
        players: state.players.map((p) => ({ ...p, resources: NO_RESOURCES })),
      }),
    ).toEqual(riskyMove);
  });

  it("если враг не в своём городе, прирост не даёт ему немедленного усиления", () => {
    const away = fullyKnownTo(put(position(), "A", 14, 4), 1);
    expect(chooseMapCommand(away)).toEqual(riskyMove);
  });
});
