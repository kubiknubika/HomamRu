import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startGame } from "../game/maps.ts";
import { Legend } from "./Legend.tsx";
import { LegendMapArt, legendMapArt } from "./LegendMapArt.tsx";

const paths = [
  "mines/sawmill.png",
  "mines/ore-pit.png",
  "mines/gold-mine.png",
  "mines/alchemist-lab.png",
  "mines/sulfur-dune.png",
  "mines/crystal-cavern.png",
  "mines/gem-pond.png",
  "terrain/obstacle.png",
];

afterEach(() => vi.unstubAllGlobals());

describe("примеры карты в обозначениях", () => {
  it("выбирает только безопасные и существующие файлы в своей группе", () => {
    for (const path of paths) {
      const [group, file] = path.split("/");
      if ((group !== "mines" && group !== "terrain") || file === undefined) throw new Error(path);
      const id = file.slice(0, -4);
      expect(legendMapArt(group, id, paths)).toContain(`assets/${path}`);
      expect(legendMapArt(group, id, [])).toBeUndefined();
    }
    expect(legendMapArt("mines", "obstacle", paths)).toBeUndefined();
    expect(legendMapArt("mines", "../sawmill", ["mines/../sawmill.png"])).toBeUndefined();
  });

  it("примеры героев, городов и охранника используют разные группы и точные ID", () => {
    const examples = [
      "heroes/ratibor.png",
      "heroes/velena.png",
      "towns/castle.png",
      "towns/glade.png",
      "guards/militia.png",
    ];
    expect(legendMapArt("heroes", "ratibor", examples)).toContain("assets/heroes/ratibor.png");
    expect(legendMapArt("towns", "castle", examples)).toContain("assets/towns/castle.png");
    expect(legendMapArt("guards", "militia", examples)).toContain("assets/guards/militia.png");
    expect(legendMapArt("heroes", "militia", examples)).toBeUndefined();
    expect(legendMapArt("heroes", "../ratibor", ["heroes/../ratibor.png"])).toBeUndefined();
    vi.stubGlobal("MAP_ASSETS", examples);
    const html = renderToStaticMarkup(
      createElement(Legend, { state: startGame(0), onClose: () => {} }),
    );
    for (const path of examples) expect(html).toContain(`assets/${path}`);
    expect(html.match(/class="legend-art-badge"/g)).toHaveLength(4);
    expect(html).toContain("background-color:#c8372d");
    expect(html).toContain("background-color:#2d6fc8");
    expect(html).toContain('background-color:#c8372d">A</span>');
    expect(html).toContain('background-color:#2d6fc8">B</span>');
    expect(html).toContain("Герои, города и их");
    expect(html).toContain("Охранник: рисунок или буква существа");
  });

  it("отсутствующий файл не создаёт запрос; рисунок декоративен", () => {
    vi.stubGlobal("MAP_ASSETS", []);
    expect(
      renderToStaticMarkup(createElement(LegendMapArt, { group: "mines", id: "sawmill" })),
    ).toBe("");
    vi.stubGlobal("MAP_ASSETS", paths);
    const html = renderToStaticMarkup(
      createElement(LegendMapArt, { group: "mines", id: "sawmill" }),
    );
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('alt=""');
    expect(html).toContain("assets/mines/sawmill.png");
  });

  it("показывает восемь правильных примеров, сохраняя заглушки и подписи", () => {
    vi.stubGlobal("MAP_ASSETS", paths);
    const html = renderToStaticMarkup(
      createElement(Legend, { state: startGame(0), onClose: () => {} }),
    );
    for (const path of paths) expect(html).toContain(`assets/${path}`);
    expect(html.match(/class="legend-cell legend-art"/g)).toHaveLength(8);
    expect(html).toContain("legend-mine legend-wood");
    expect(html).toContain("Лесопилка: дерево каждый день");
    expect(html).toContain("Преграда (#): пройти нельзя");
    expect(html).toContain("Закрыть");
    vi.stubGlobal("MAP_ASSETS", []);
    const missing = renderToStaticMarkup(
      createElement(Legend, { state: startGame(0), onClose: () => {} }),
    );
    expect(missing).not.toContain('class="legend-cell legend-art"');
    expect(missing).toContain("legend-mine legend-wood");
    expect(missing).toContain("Лесопилка: дерево каждый день");
  });
});
