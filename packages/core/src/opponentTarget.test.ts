// Выбор бесплатной цели не должен зависеть от порядка объектов в состоянии.
import { describe, expect, it } from "vitest";
import { army, duel, withoutHero } from "./duelKit.ts";
import { chooseMapCommand } from "./opponent.ts";
import type { MapObjectDefinition } from "./types.ts";

const north: MapObjectDefinition = { type: "mine", x: 0, y: 1, kind: "sawmill" };
const east: MapObjectDefinition = { type: "mine", x: 1, y: 0, kind: "ore-pit" };

function stateFor(objects: MapObjectDefinition[]) {
  return withoutHero(duel(objects, army("militia:100")), "B");
}

describe("выбор бесплатной цели", () => {
  it("перестановка объектов не меняет команду при равных путях", () => {
    const initial = stateFor([north, east]);
    for (let seed = 1; seed <= 100; seed += 1) {
      const state = { ...initial, rng: { s: seed } };
      const reversed = { ...state, objects: state.objects.toReversed() };
      const before = JSON.stringify(state);
      expect(chooseMapCommand(reversed)).toEqual(chooseMapCommand(state));
      expect(JSON.stringify(state)).toBe(before);
    }
  });

  it("всегда выбирает ближайшую цель, когда цена пути различается", () => {
    const far: MapObjectDefinition = { type: "mine", x: 5, y: 0, kind: "ore-pit" };
    const initial = stateFor([far, north]);
    for (let seed = 1; seed <= 100; seed += 1) {
      expect(chooseMapCommand({ ...initial, rng: { s: seed } })).toEqual({
        type: "moveHero",
        player: 0,
        heroId: "A",
        path: ["S"],
      });
    }
  });
});
