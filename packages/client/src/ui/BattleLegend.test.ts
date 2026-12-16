import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { battleFieldImage } from "../battle/battleAssets.ts";
import { CELL_LOOK_COLORS, CELL_MARK_STYLES, RING_MARK_STYLES } from "../battle/battleStubs.ts";
import { BattleLegend, BattleLegendContent } from "./BattleLegend.tsx";

afterEach(() => vi.unstubAllGlobals());

describe("обозначения боя", () => {
  it("выбирает только точные безопасные пути существующих изображений поля", () => {
    expect(battleFieldImage("mine", ["field/mine.png"])).toContain("assets/battle/field/mine.png");
    expect(battleFieldImage("mine", ["units/mine.png"])).toBeUndefined();
    expect(battleFieldImage("../mine", ["field/../mine.png"])).toBeUndefined();
    expect(battleFieldImage("Mine", ["field/Mine.png"])).toBeUndefined();
    expect(battleFieldImage("mine", [])).toBeUndefined();
  });

  it("объясняет объекты и подсветки, используя цвета поля и точные имеющиеся изображения", () => {
    vi.stubGlobal("BATTLE_ASSETS", ["field/mine.png", "field/wall-cracked.png", "units/mine.png"]);
    const html = renderToStaticMarkup(createElement(BattleLegendContent));
    for (const text of [
      "Препятствие",
      "Силовое поле",
      "Стена огня",
      "Зыбучие пески",
      "Мина",
      "Стена",
      "ворота",
      "Ров",
      "Башня",
      "Подсветка клеток",
      "Кольца и метки отрядов",
      "Скрытые чужие ловушки не раскрываются",
    ])
      expect(html).toContain(text);
    expect(html).toContain(`background-color:#${CELL_LOOK_COLORS.mine.toString(16)}`);
    expect(html).toContain(`background-color:#${CELL_MARK_STYLES.attackChoice.color.toString(16)}`);
    expect(html).toContain(
      `border-color:#${RING_MARK_STYLES.inspected.color.toString(16).padStart(6, "0")}`,
    );
    expect(html).toContain("assets/battle/field/mine.png");
    expect(html).toContain("assets/battle/field/wall-cracked.png");
    expect(html).not.toContain("assets/battle/units/mine.png");
    expect(html).not.toContain("assets/battle/field/fire-wall.png");
    expect(html).toContain('aria-hidden="true"');
  });

  it("без рисунков сохраняет все текстовые пояснения, образцы и навигацию", () => {
    vi.stubGlobal("BATTLE_ASSETS", []);
    const html = renderToStaticMarkup(createElement(BattleLegend, { onClose: () => {} }));
    expect(html).not.toContain("<img");
    expect(html).toContain("Мина: свои видны, чужие скрыты, пока не открыты.");
    expect(html).toContain("battle-legend-cell");
    expect(html).toContain("battle-legend-unit-1");
    expect(html).toContain("battle-legend-unit-2");
    expect(html).toContain("1: 12");
    expect(html).toContain("2: 10");
    expect(html).toContain('class="dialog battle-legend-dialog battle-field-dialog"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="Разделы обозначений боя"');
    for (const label of ["Закрыть", "Поле и осада", "Клетки", "Отряды"])
      expect(html).toContain(`>${label}</button>`);
  });
});
