import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mapIndexOf, startGame } from "../game/maps.ts";
import { Legend, legendCreatures } from "./Legend.tsx";

const state = startGame(0);
afterEach(() => vi.unstubAllGlobals());

describe("справка карты и поиск", () => {
  it("сохраняет все примеры и объяснения без изображений, с доступными разделами", () => {
    vi.stubGlobal("MAP_ASSETS", []);
    const html = renderToStaticMarkup(createElement(Legend, { state, onClose: () => {} }));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="Разделы обозначений карты"');
    for (const heading of [
      "Герои, города и шахты",
      "Ресурсы и местность",
      "Путь и зона охранника",
      "Сколько охранников",
      "Буквы охранников",
      "Управление",
    ])
      expect(html).toContain(heading);
    for (const text of [
      "Ваш герой",
      "Кучка золота",
      "Преграда (#): пройти нельзя",
      "Сюда дойти нельзя",
      "Зона охранника",
      "Первое касание показывает путь",
    ])
      expect(html).toContain(text);
    expect(html).toContain("Поиск существа");
    expect(html.match(/<li>/g)).toHaveLength(state.creatures.length);
    expect(html).not.toContain('id="map-legend-players"');
  });

  it("показывает раздел и метки игроков только в многопользовательской партии", () => {
    const multi = startGame(mapIndexOf("four-outposts"));
    const html = renderToStaticMarkup(createElement(Legend, { state: multi, onClose: () => {} }));
    expect(multi.players.length).toBeGreaterThan(2);
    expect(html).toContain('id="map-legend-players"');
    for (const player of multi.players) expect(html).toContain(`Игрок ${player.id + 1}`);
  });

  it("поиск учитывает пробелы, регистр и е/ё, не меняя данные и не читая состояние объектов", () => {
    const first = state.creatures[0];
    if (first === undefined) throw new Error("нет существ");
    const testState = {
      ...state,
      creatures: [{ ...first, name: "Ёж особый" }, ...state.creatures],
    };
    const before = JSON.stringify(testState);
    expect(legendCreatures(testState, "   ЕЖ   ").map((item) => item.name)).toEqual(["Ёж особый"]);
    expect(legendCreatures(testState, "нет такого названия!!!")).toEqual([]);
    expect(legendCreatures(testState, "  ")).toHaveLength(testState.creatures.length);
    expect(JSON.stringify(testState)).toBe(before);
    expect(legendCreatures({ ...testState, objects: [] }, "еж")).toEqual(
      legendCreatures(testState, "еж"),
    );
  });
});
