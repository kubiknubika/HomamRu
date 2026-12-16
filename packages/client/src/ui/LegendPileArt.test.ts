import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startGame } from "../game/maps.ts";
import { Legend } from "./Legend.tsx";
import { legendPilePath, LegendPileArt } from "./LegendPileArt.tsx";

afterEach(() => vi.unstubAllGlobals());

describe("примеры кучек ресурсов в обозначениях", () => {
  it("выбирает стиль как карта, при отсутствии или ошибке использует свой рисунок", () => {
    const paths = ["piles/gold.png", "resources/fivem/gold.png", "resources/saint11/gold.png"];
    expect(legendPilePath("gold", "classic", paths)).toBe("piles/gold.png");
    expect(legendPilePath("gold", "fivem", paths)).toBe("resources/fivem/gold.png");
    expect(legendPilePath("gold", "saint11", paths)).toBe("resources/saint11/gold.png");
    expect(legendPilePath("gold", "horizons", paths)).toBe("piles/gold.png");
    expect(legendPilePath("gold", "fivem", paths, ["resources/fivem/gold.png"])).toBe(
      "piles/gold.png",
    );
    expect(
      legendPilePath("gold", "fivem", paths, ["resources/fivem/gold.png", "piles/gold.png"]),
    ).toBeUndefined();
    expect(legendPilePath("gold", "classic", [])).toBeUndefined();
  });

  it("все семь кучек используют собственный ID и запасные варианты", () => {
    const resources = ["gold", "wood", "ore", "mercury", "sulfur", "crystal", "gems"] as const;
    for (const resource of resources) {
      const own = `piles/${resource}.png`,
        chosen = `resources/fivem/${resource}.png`;
      expect(legendPilePath(resource, "classic", [own, chosen])).toBe(own);
      expect(legendPilePath(resource, "fivem", [own, chosen])).toBe(chosen);
      for (const style of ["saint11", "horizons"] as const) {
        const styled = `resources/${style}/${resource}.png`;
        expect(legendPilePath(resource, style, [own, styled])).toBe(styled);
        expect(legendPilePath(resource, style, [own])).toBe(own);
      }
      expect(legendPilePath(resource, "fivem", [own, chosen], [chosen])).toBe(own);
      expect(legendPilePath(resource, "fivem", [own, chosen], [chosen, own])).toBeUndefined();
    }
    vi.stubGlobal(
      "MAP_ASSETS",
      resources.map((resource) => `piles/${resource}.png`),
    );
    const html = renderToStaticMarkup(
      createElement(Legend, { state: startGame(0), onClose: () => {} }),
    );
    for (const resource of resources) {
      expect(html).toContain(`assets/piles/${resource}.png`);
      expect(html).toContain(`legend-pile legend-${resource}`);
    }
  });

  it("не запрашивает отсутствующий файл и оставляет ромб и подпись", () => {
    vi.stubGlobal("MAP_ASSETS", []);
    expect(renderToStaticMarkup(createElement(LegendPileArt, { resource: "gold" }))).toBe("");
    const html = renderToStaticMarkup(
      createElement(Legend, { state: startGame(0), onClose: () => {} }),
    );
    for (const [id, name] of [
      ["gold", "золота"],
      ["wood", "дерева"],
      ["ore", "руды"],
      ["mercury", "ртути"],
      ["sulfur", "серы"],
      ["crystal", "кристаллов"],
      ["gems", "самоцветов"],
    ]) {
      expect(html).toContain(`legend-pile legend-${id}`);
      expect(html).toContain(`Кучка ${name}`);
      expect(html).not.toContain(`assets/piles/${id}.png`);
    }
  });

  it("декоративный пример встроен рядом с заглушкой и не заменяет её", () => {
    vi.stubGlobal("MAP_ASSETS", ["piles/gold.png"]);
    const html = renderToStaticMarkup(
      createElement(Legend, { state: startGame(0), onClose: () => {} }),
    );
    expect(html).toContain("legend-pile legend-gold");
    expect(html).toContain("assets/piles/gold.png");
    expect(html).toContain('class="legend-cell legend-art" aria-hidden="true"');
    expect(html).toContain('alt=""');
    expect(html).toContain("Кучка золота");
  });
});
