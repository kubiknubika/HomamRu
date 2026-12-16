// Компьютерные команды не зависят от скрытой части карты: docs/mechanics/42-opponent.md.
import { describe, expect, it } from "vitest";
import { duel, end, enemyTown, HOME, run } from "./duelKit.ts";
import { chooseMapCommand } from "./opponent.ts";
import type { GameState, MapObjectDefinition } from "./types.ts";

describe("городская команда компьютера и скрытая карта", () => {
  it("выбор действия в городе не зависит от скрытых героя, объекта или рельефа", () => {
    const hiddenPile: MapObjectDefinition = {
      type: "pile",
      x: 0,
      y: 7,
      resource: "gold",
      amount: 100,
    };
    const state = run(duel([HOME, enemyTown(), hiddenPile]), end(0));
    const command = chooseMapCommand(state);
    expect(command.type).toBe("build");

    const hiddenVariant: GameState = {
      ...state,
      map: {
        ...state.map,
        terrain: state.map.terrain.map((row, y) => (y === 7 ? `#${row.slice(1)}` : row)),
      },
      heroes: state.heroes.map((hero) => (hero.owner === 0 ? { ...hero, x: 0, y: 7 } : hero)),
      objects: state.objects.map((object) =>
        object.type === "pile" ? { ...object, x: 1, y: 7 } : object,
      ),
    };
    expect(chooseMapCommand(hiddenVariant)).toEqual(command);
  });
});
