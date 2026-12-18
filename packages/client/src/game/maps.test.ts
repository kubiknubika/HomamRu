// Карты экрана: docs/mechanics/25-first-map.md. Каждая карта открывается, начинается
// и отдаёт партию — проверка ловит и испорченный файл, и новое поле, которое карта
// перестала понимать (так было с пределом времени daysLimit).
import { describe, expect, it } from "vitest";
import { MAP_COUNT, mapIndexOf, mapLabel, mapPickerLabel, startGame } from "./maps.ts";

describe("карты экрана", () => {
  it("каждая карта начинается и отдаёт партию", () => {
    expect(MAP_COUNT).toBeGreaterThan(0);
    for (let index = 0; index < MAP_COUNT; index += 1) {
      const state = startGame(index);
      expect(state.day).toBe(1);
      expect(state.outcome).toBeNull();
      expect(state.heroes.length).toBeGreaterThan(0);
      expect(state.map.terrain.length).toBeGreaterThan(0);
    }
  });

  it("карта по номеру называется своим именем", () => {
    for (let index = 0; index < MAP_COUNT; index += 1) {
      const state = startGame(index);
      expect(mapIndexOf(state.map.id)).toBe(index);
      expect(mapLabel(index)).not.toBe("");
      expect(state.map.name).not.toBe("");
    }
  });

  it.each([
    ["two-passes", "Два прохода (пробная)"],
    ["open-valley", "Открытая долина (пробная)"],
    ["long-detour", "Длинный обход (пробная)"],
    ["three-trails", "Три тропы (пробная)"],
  ])("новая карта %s доступна человеку против компьютера", (id, label) => {
    const index = mapIndexOf(id);
    const state = startGame(index);
    expect(index).not.toBe(0);
    expect(mapLabel(index)).toBe(label);
    expect(state.map.id).toBe(id);
    expect(state.players.map((player) => player.kind)).toEqual(["human", "computer"]);
    expect(state.map.daysLimit).toBe(120);
  });

  it("two-routes доступна для двух игроков", () => {
    const index = mapIndexOf("two-routes");
    const state = startGame(index);
    expect(index).not.toBe(0);
    expect(mapLabel(index)).toBe("Две дороги (пробная)");
    expect(state.map.id).toBe("two-routes");
    expect(state.players.map((player) => player.kind)).toEqual(["human", "computer"]);
    expect(state.map.daysLimit).toBe(120);
  });

  it("serpentine доступна для двух игроков", () => {
    const index = mapIndexOf("serpentine");
    const state = startGame(index);
    expect(index).not.toBe(0);
    expect(mapLabel(index)).toBe("Серпантин (пробная)");
    expect(state.map.id).toBe("serpentine");
    expect(state.players.map((player) => player.kind)).toEqual(["human", "computer"]);
    expect(state.map.daysLimit).toBe(120);
  });

  it("common-shelf доступна для двух игроков", () => {
    const index = mapIndexOf("common-shelf");
    const state = startGame(index);
    expect(index).not.toBe(0);
    expect(mapLabel(index)).toBe("Общий уступ (пробная)");
    expect(state.map.id).toBe("common-shelf");
    expect(state.players.map((player) => player.kind)).toEqual(["human", "computer"]);
    expect(state.map.daysLimit).toBe(120);
  });

  it("four-arcs доступна для четырёх игроков", () => {
    const index = mapIndexOf("four-arcs");
    const state = startGame(index);
    expect(index).not.toBe(0);
    expect(mapLabel(index)).toBe("Четыре дуги (пробная)");
    expect(state.map.id).toBe("four-arcs");
    expect(state.players.map((player) => player.kind)).toEqual([
      "human",
      "computer",
      "computer",
      "computer",
    ]);
    expect(state.map.daysLimit).toBe(120);
  });

  it("four-provinces доступна для четырёх игроков", () => {
    const index = mapIndexOf("four-provinces");
    const state = startGame(index);
    expect(index).not.toBe(0);
    expect(mapLabel(index)).toBe("Четыре провинции (пробная)");
    expect(state.map.id).toBe("four-provinces");
    expect(state.players.map((player) => player.kind)).toEqual([
      "human",
      "computer",
      "computer",
      "computer",
    ]);
    expect(state.map.daysLimit).toBe(120);
  });

  it("three-approaches доступна для трёх игроков", () => {
    const index = mapIndexOf("three-approaches");
    const state = startGame(index);
    expect(index).not.toBe(0);
    expect(mapLabel(index)).toBe("Три подступа (пробная)");
    expect(state.map.id).toBe("three-approaches");
    expect(state.players.map((player) => player.kind)).toEqual(["human", "computer", "computer"]);
    expect(state.map.daysLimit).toBe(120);
  });

  it("three-nodes доступна для трёх игроков", () => {
    const index = mapIndexOf("three-nodes");
    const state = startGame(index);
    expect(index).not.toBe(0);
    expect(mapLabel(index)).toBe("Три узла (пробная)");
    expect(state.map.id).toBe("three-nodes");
    expect(state.players.map((player) => player.kind)).toEqual(["human", "computer", "computer"]);
    expect(state.map.daysLimit).toBe(120);
  });

  it("outer-loop доступна для четырёх игроков", () => {
    const index = mapIndexOf("outer-loop");
    const state = startGame(index);
    expect(index).not.toBe(0);
    expect(mapLabel(index)).toBe("Внешний круг (пробная)");
    expect(state.map.id).toBe("outer-loop");
    expect(state.players.map((player) => player.kind)).toEqual([
      "human",
      "computer",
      "computer",
      "computer",
    ]);
    expect(state.map.daysLimit).toBe(120);
  });

  it("four-gates доступна для четырёх игроков", () => {
    const index = mapIndexOf("four-gates");
    const state = startGame(index);
    expect(index).not.toBe(0);
    expect(mapLabel(index)).toBe("Четыре врата (пробная)");
    expect(state.map.id).toBe("four-gates");
    expect(state.players.map((player) => player.kind)).toEqual([
      "human",
      "computer",
      "computer",
      "computer",
    ]);
    expect(state.map.daysLimit).toBe(120);
  });

  it("неизвестный номер карты — ошибка, а не молчаливая партия", () => {
    expect(() => startGame(MAP_COUNT)).toThrow(/Карты с номером/);
  });

  it("проверочная карта дороги и трудной местности доступна для игры", () => {
    const index = mapIndexOf("test-terrain");
    const state = startGame(index);
    expect(state.map.terrain[1]).toBe(".===~~..");
    expect(state.players.map((player) => player.kind)).toEqual(["human"]);
    expect(mapLabel(index)).toBe("дороги и трудная местность");
    expect(mapPickerLabel(index)).toBe("Пути/рельеф");
  });

  it("карты соперников и первая карта знают предел времени", () => {
    const first = startGame(0);
    expect(first.map.daysLimit).toBe(120);
  });
});
