import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { startGame } from "../game/maps.ts";
import { HeroWindow } from "./HeroWindow.tsx";

describe("разделы окна героя", () => {
  it("переходы не прячут показатели, навыки, книгу или армию и не меняют пустые состояния", () => {
    const state = startGame(0),
      hero = state.heroes[0];
    if (hero === undefined) throw new Error("нет героя");
    const html = renderToStaticMarkup(
      createElement(HeroWindow, {
        state,
        hero: { ...hero, skills: [], spells: [], book: false },
        onClose: () => {},
      }),
    );
    expect(html).toContain('aria-label="Разделы героя"');
    expect(html.match(/class="hero-nav-button"/g)).toHaveLength(4);
    for (const id of ["stats", "skills", "book", "army"])
      expect(html).toContain(`data-hero-section="${id}"`);
    expect(html).toContain("Навыков нет");
    expect(html).toContain("Книги нет");
    expect(html).toContain("Ополченец: 20");
    expect(html).toContain("Закрыть");
  });
});
