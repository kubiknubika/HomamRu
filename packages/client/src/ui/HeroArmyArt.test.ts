import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { startGame } from "../game/maps.ts";
import { HeroWindow } from "./HeroWindow.tsx";

it("рисунки армии героя не заменяют названия и численность", () => {
  const state = startGame(0);
  const hero = state.heroes[0];
  if (hero === undefined) throw new Error("нет героя");
  const html = renderToStaticMarkup(createElement(HeroWindow, { state, hero, onClose: () => {} }));
  expect(html).toContain("Ополченец: 20");
  expect(html).toContain("Пращник: 8");
  expect(html).toContain('class="hero-portrait"');
  expect(html).toContain('class="dialog-text hero-card" data-hero-section="skills"');
  expect(html).toContain('class="dialog-text battle-journal hero-card" data-hero-section="book"');
  expect(html).toContain('class="dialog-text hero-card" data-hero-section="army"');
  expect(html.match(/class="hero-army-row"/g)).toHaveLength(2);
  expect(html.match(/class="creature-portrait" aria-hidden="true"/g)).toHaveLength(2);
  expect(html).toContain("Закрыть");
});
