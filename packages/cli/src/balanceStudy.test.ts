import { createGame, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { balanceMap, balanceState } from "./balanceStudy.ts";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const map = loadRivalsMap("four-corners");

describe("диагностика баланса", () => {
  it("меняет стороны и владельцев городов, не перемещая объекты", () => {
    const swapped = balanceMap(map, "swapped");
    expect(swapped.players[0]?.hero).toEqual(map.players[1]?.hero);
    expect(swapped.players[1]?.hero).toEqual(map.players[0]?.hero);
    expect(swapped.objects?.map((object) => [object.x, object.y])).toEqual(
      map.objects?.map((object) => [object.x, object.y]),
    );
    expect(
      swapped.objects?.filter((object) => object.type === "town").map((town) => town.owner),
    ).toEqual([1, 0]);
  });

  it("поворот на 180 градусов дважды возвращает карту", () => {
    const rotated = balanceMap(map, "rotated");
    expect(rotated.players[0]?.hero.x).toBe(33);
    expect(rotated.players[0]?.hero.y).toBe(33);
    expect(balanceMap(rotated, "rotated")).toEqual(map);
  });

  it("меняет порядок только шахт, не меняя стартовое состояние и жребий", () => {
    const created = createGame(map, 1, loadDefaults());
    expect(created.ok).toBe(true);
    if (!created.ok) throw new Error("Карта не загрузилась");
    const state = balanceState(created.state, "reverse-mines");
    expect(state.rng).toEqual(created.state.rng);
    expect(state.players).toEqual(created.state.players);
    expect(state.heroes).toEqual(created.state.heroes);
    expect(state.objects.filter((object) => object.type === "mine")).toEqual(
      created.state.objects.filter((object) => object.type === "mine").toReversed(),
    );
    expect(state.objects.filter((object) => object.type !== "mine")).toEqual(
      created.state.objects.filter((object) => object.type !== "mine"),
    );
  });

  it("перестановка шахт не меняет команды целой партии", () => {
    for (const seed of [1, 2, 3]) {
      const created = createGame(map, seed, loadDefaults());
      if (!created.ok) throw new Error("Карта не загрузилась");
      const original = playComputerGame(created.state, 120);
      const reversed = playComputerGame(balanceState(created.state, "reverse-mines"), 120);
      expect(original.problems).toEqual([]);
      expect(reversed.problems).toEqual([]);
      expect(original.state.winner).not.toBeNull();
      expect(reversed.commands).toEqual(original.commands);
      expect(reversed.state.winner).toBe(original.state.winner);
    }
  }, 30_000);
});
