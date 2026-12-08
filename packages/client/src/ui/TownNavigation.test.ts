import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { TownNavigation } from "./TownNavigation.tsx";

afterEach(() => vi.unstubAllGlobals());

const render = (market: boolean, guild: boolean, tavern: boolean) =>
  renderToStaticMarkup(
    createElement(TownNavigation, { market, guild, tavern, onNavigate: () => {} }),
  );

it("показывает только существующие разделы, сохраняя текст и порядок", () => {
  vi.stubGlobal("BUILDING_PICTURES", [
    "town-hall",
    "fort",
    "barracks",
    "market",
    "mage-guild",
    "tavern",
  ]);
  const basic = render(false, false, false);
  expect(basic).toContain('aria-label="Разделы города"');
  expect(basic.match(/class="town-button town-navigation-button"/g)).toHaveLength(3);
  expect(basic).not.toContain("Рынок");
  expect(basic).not.toContain("Гильдия");
  expect(basic).not.toContain("Таверна");
  const all = render(true, true, true);
  expect(all.match(/class="town-button town-navigation-button"/g)).toHaveLength(6);
  expect(all.match(/aria-hidden="true"/g)).toHaveLength(6);
  const text = all.replace(/<[^>]+>/g, "");
  expect(text).toMatch(/Здания.*Наём.*Армии.*Рынок.*Гильдия.*Таверна/);
  for (const id of ["town-hall", "fort", "barracks", "market", "mage-guild", "tavern"])
    expect(all).toContain(`building-${id}.png`);
});

it("без файлов переходы остаются текстовыми", () => {
  vi.stubGlobal("BUILDING_PICTURES", []);
  const html = renderToStaticMarkup(
    createElement(TownNavigation, {
      market: true,
      guild: true,
      tavern: true,
      onNavigate: () => {},
    }),
  );
  expect(html).not.toContain("<img");
  expect(html).toContain("Гильдия");
  expect(html.match(/class="town-button town-navigation-button"/g)).toHaveLength(6);
});

it("независимо отображает каждый из трёх дополнительных разделов", () => {
  for (const market of [false, true])
    for (const guild of [false, true])
      for (const tavern of [false, true]) {
        const html = renderToStaticMarkup(
          createElement(TownNavigation, { market, guild, tavern, onNavigate: () => {} }),
        );
        expect(html.includes(">Рынок</span>")).toBe(market);
        expect(html.includes(">Гильдия</span>")).toBe(guild);
        expect(html.includes(">Таверна</span>")).toBe(tavern);
      }
});
