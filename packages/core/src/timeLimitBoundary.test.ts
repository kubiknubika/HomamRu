// Порядок событий на границе срока — docs/mechanics/03-time.md и 41-victory.md.
import { describe, expect, it } from "vitest";
import { applyCommand } from "./commands.ts";
import { createGame } from "./game.ts";
import { CONTENT } from "./testkit.ts";
import type { GameState } from "./types.ts";

/** Два игрока, у первого город с доходом и жилищем, отдельно охранник. */
function lastDay(): GameState {
  const created = createGame(
    {
      id: "boundary",
      name: "Граница срока",
      terrain: Array.from({ length: 8 }, () => "........"),
      players: [
        { hero: { x: 0, y: 0, knowledge: 1, army: [{ creature: "militia", count: 10 }] } },
        { hero: { x: 7, y: 7, army: [{ creature: "militia", count: 10 }] } },
      ],
      objects: [
        {
          type: "town",
          x: 1,
          y: 1,
          owner: 0,
          buildings: ["tavern", "fort", "militia-yard", "town-hall"],
        },
        { type: "guard", x: 4, y: 4, creature: "militia", count: 10 },
      ],
      daysLimit: 7,
    },
    1,
    CONTENT,
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  return {
    ...created.state,
    day: 7,
    currentPlayer: 1,
    heroes: created.state.heroes.map((hero) => ({
      ...hero,
      movement: 0,
      mana: 0,
      visions: 1,
      disguise: 1,
    })),
    objects: created.state.objects.map((object) =>
      object.type === "town" ? { ...object, builtToday: true } : object,
    ),
  };
}

function end(state: GameState) {
  const result = applyCommand(state, { type: "endTurn", player: state.currentPlayer });
  if (!result.ok) throw new Error(result.message);
  return result;
}

describe("граница срока на начале недели", () => {
  it("сначала обновляет день и недельные данные, затем объявляет исход, не выдавая доход", () => {
    const before = lastDay();
    const limited = end(before);
    const unlimited = end({ ...before, map: { ...before.map, daysLimit: undefined } });

    expect(limited.state).toMatchObject({
      day: 8,
      currentPlayer: 0,
      outcome: "victory",
      winner: 0,
    });
    expect(limited.state.heroes[0]).toMatchObject({
      movement: 1000,
      mana: 1,
      visions: 0,
      disguise: 0,
    });
    expect(limited.state.objects.find((object) => object.type === "town")).toMatchObject({
      builtToday: false,
      available: [{ creature: "militia", count: 28 }],
    });
    expect(limited.state.objects.find((object) => object.type === "guard")).toMatchObject({
      count: 11,
    });
    expect(limited.state.players[0]?.resources).toEqual(before.players[0]?.resources);
    expect(unlimited.state.players[0]?.resources.gold).toBe(
      (before.players[0]?.resources.gold ?? 0) + 1000,
    );
    expect(limited.state.rng).toEqual(unlimited.state.rng);
    expect(limited.state.players[0]?.tavern).toEqual(unlimited.state.players[0]?.tavern);
    expect(limited.events.map((event) => event.type)).toEqual([
      "turnEnded",
      "dayStarted",
      "guardGrew",
      "creaturesGrew",
      "tavernChanged",
      "gameOver",
    ]);
    expect(limited.events.at(-1)).toMatchObject({ type: "gameOver", byTime: true, winner: 0 });
    expect(unlimited.events.at(-1)).toMatchObject({ type: "incomeReceived", player: 0 });
    expect(applyCommand(limited.state, { type: "endTurn", player: 0 })).toMatchObject({
      ok: false,
      code: "GAME_OVER",
    });
  });

  it("не считает ожидающий в жилище прирост частью армии при определении победителя", () => {
    const before = lastDay();
    const state = {
      ...before,
      heroes: before.heroes.map((hero) =>
        hero.owner === 1 ? { ...hero, army: [{ creature: "militia", count: 11 }] } : hero,
      ),
    };
    const result = end(state);
    expect(result.state.objects.find((object) => object.type === "town")).toMatchObject({
      available: [{ creature: "militia", count: 28 }],
    });
    expect(result.state).toMatchObject({ outcome: "victory", winner: 1 });
  });

  it("выбывание в конце хода происходит раньше начала дня и проверки срока", () => {
    const before = lastDay();
    const state = {
      ...before,
      players: before.players.map((player) =>
        player.id === 1 ? { ...player, townlessDays: 6 } : player,
      ),
    };
    const result = end(state);
    expect(result.state).toMatchObject({ day: 7, outcome: "victory", winner: 0 });
    expect(result.events.map((event) => event.type)).toEqual([
      "turnEnded",
      "townlessCountdown",
      "playerEliminated",
      "gameOver",
    ]);
    expect(result.events.at(-1)).toEqual({ type: "gameOver", outcome: "victory", winner: 0 });
  });

  it("в одиночной партии по истечении срока побеждает единственный игрок", () => {
    const created = createGame(
      {
        id: "solo-boundary",
        name: "Одиночная граница срока",
        terrain: Array.from({ length: 8 }, () => "........"),
        players: [{ hero: { x: 0, y: 0, army: [{ creature: "militia", count: 10 }] } }],
        daysLimit: 7,
      },
      1,
      CONTENT,
    );
    if (!created.ok) throw new Error(JSON.stringify(created.errors));
    const before = end({ ...created.state, day: 6 });
    expect(before.state).toMatchObject({ day: 7, outcome: null, winner: null });
    const result = end(before.state);
    expect(result.state).toMatchObject({ day: 8, outcome: "victory", winner: 0 });
    expect(result.events.at(-1)).toEqual({
      type: "gameOver",
      outcome: "victory",
      winner: 0,
      byTime: true,
    });
    expect(applyCommand(result.state, { type: "endTurn", player: 0 })).toMatchObject({
      ok: false,
      code: "GAME_OVER",
    });
    const noLimit = end({
      ...created.state,
      day: 7,
      map: { ...created.state.map, daysLimit: undefined },
    });
    expect(noLimit.state).toMatchObject({ day: 8, outcome: null, winner: null });
    const doomed = end({
      ...created.state,
      day: 7,
      players: created.state.players.map((player) => ({ ...player, townlessDays: 6 })),
    });
    expect(doomed.state).toMatchObject({ day: 7, outcome: "defeat", winner: null });
    expect(doomed.events.at(-1)).toEqual({ type: "gameOver", outcome: "defeat", winner: null });
  });
});
