// Три и четыре игрока: очередь, выбывание и срок — 40-two-players.md, 41-victory.md.
import { describe, expect, it } from "vitest";
import { applyCommand } from "./commands.ts";
import { createGame } from "./game.ts";
import type { GameEvent } from "./events.ts";
import { settlePlayers } from "./players.ts";
import { CONTENT, TEST_ARMY } from "./testkit.ts";
import type { GameState, MapDefinition } from "./types.ts";

function start(count: number): GameState {
  const map: MapDefinition = {
    id: "many",
    name: "Несколько",
    terrain: Array.from({ length: 8 }, () => "........"),
    players: Array.from({ length: count }, (_, id) => ({
      kind: id === 0 ? "human" : "computer",
      hero: { x: id * 2, y: 0, army: TEST_ARMY },
    })),
    objects: Array.from({ length: count }, (_, owner) => ({
      type: "town" as const,
      x: owner * 2,
      y: 7,
      owner,
      buildings: ["tavern"],
    })),
    daysLimit: 1,
  };
  const created = createGame(map, 1, CONTENT);
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  return created.state;
}

describe("партия на нескольких игроков", () => {
  it.each([3, 4])("принимает %i игроков, ходит по порядку и решает исход по сроку", (count) => {
    let state = start(count);
    expect(state.heroes.map((hero) => hero.owner)).toEqual(
      Array.from({ length: count }, (_, i) => i),
    );
    expect(new Set(state.heroes.map((hero) => hero.id)).size).toBe(count);
    for (let player = 0; player < count - 1; player += 1) {
      expect(state.currentPlayer).toBe(player);
      const result = applyCommand(state, { type: "endTurn", player });
      if (!result.ok) throw new Error(result.message);
      state = result.state;
      expect(state.day).toBe(1);
      expect(state.outcome).toBeNull();
    }
    expect(state.currentPlayer).toBe(count - 1);
    const last = applyCommand(state, { type: "endTurn", player: count - 1 });
    if (!last.ok) throw new Error(last.message);
    expect(last.state).toMatchObject({ day: 2, outcome: "victory", winner: 0 });
    expect(last.events.at(-1)).toMatchObject({ type: "gameOver", byTime: true, winner: 0 });
  });

  it("выбывший пропускается, но игра продолжается, пока есть несколько соперников", () => {
    const initial = start(4);
    const without = {
      ...initial,
      heroes: initial.heroes.filter((hero) => hero.owner !== 1),
      objects: initial.objects.filter((object) => object.type !== "town" || object.owner !== 1),
    };
    const events: GameEvent[] = [];
    let state = settlePlayers(without, events);
    expect(state.players[1]?.eliminated).toBe(true);
    expect(state.outcome).toBeNull();
    const first = applyCommand(state, { type: "endTurn", player: 0 });
    if (!first.ok) throw new Error(first.message);
    state = first.state;
    expect(state.currentPlayer).toBe(2);
    expect(state.day).toBe(1);
    expect(state.outcome).toBeNull();
  });

  it("победа наступает, только когда остаётся один из четырёх", () => {
    const initial = start(4);
    const without = {
      ...initial,
      heroes: initial.heroes.filter((hero) => hero.owner === 3),
      objects: initial.objects.filter((object) => object.type !== "town" || object.owner === 3),
    };
    const events: GameEvent[] = [];
    const result = settlePlayers(without, events);
    expect(result).toMatchObject({ outcome: "victory", winner: 3 });
    expect(result.players.map((player) => player.eliminated)).toEqual([true, true, true, false]);
  });
});
