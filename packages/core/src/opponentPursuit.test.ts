import { describe, expect, it } from "vitest";
import { army, duel, put } from "./duelKit.ts";
import { chooseMapCommand } from "./opponent.ts";
import type { MapObjectDefinition } from "./types.ts";

const mine: MapObjectDefinition = { type: "mine", x: 0, y: 1, kind: "sawmill" };

describe("преследование достижимого противника", () => {
  it("идёт к слабому герою за два дня, не бросаясь к ближайшей шахте", () => {
    const base = duel([mine], army("militia:100"), army("militia:10"));
    const field = {
      ...base,
      map: {
        ...base.map,
        width: 20,
        height: 8,
        terrain: Array.from({ length: 8 }, () => ".".repeat(20)),
      },
    };
    const state = put(field, "B", 13, 0);
    expect(chooseMapCommand(state)).toEqual({
      type: "moveHero",
      player: 0,
      heroId: "A",
      path: Array(10).fill("E"),
    });
  });
});
