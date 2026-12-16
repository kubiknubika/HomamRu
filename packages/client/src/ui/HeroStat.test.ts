import { MAX_LEVEL } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startGame } from "../game/maps.ts";
import { HeroStat, heroStatIcon } from "./HeroStat.tsx";
import { HeroWindow } from "./HeroWindow.tsx";

const ids = [
  "level",
  "experience",
  "next-level",
  "attack",
  "defense",
  "spell-power",
  "knowledge",
  "mana",
];
afterEach(() => vi.unstubAllGlobals());

describe("декоративные значки показателей героя", () => {
  it("отбирает только точный безопасный ID из доступных", () => {
    for (const id of ids) {
      expect(heroStatIcon(id, ids)).toMatch(new RegExp(`assets/ui/stat-${id}\\.png$`));
      expect(heroStatIcon(id, [])).toBeUndefined();
      expect(heroStatIcon(`${id}-other`, ids)).toBeUndefined();
    }
    expect(heroStatIcon("../level", ["../level"])).toBeUndefined();
  });

  it("без файла оставляет текст без запроса; картинка скрыта от доступного имени", () => {
    vi.stubGlobal("STAT_PICTURES", []);
    expect(
      renderToStaticMarkup(createElement(HeroStat, { id: "attack" }, "Атака: 1")),
    ).not.toContain("<img");
    vi.stubGlobal("STAT_PICTURES", ids);
    const html = renderToStaticMarkup(createElement(HeroStat, { id: "attack" }, "Атака: 1"));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('alt=""');
    expect(html).toContain("Атака: 1");
  });

  it("окно сохраняет все значения и особый случай максимального уровня", () => {
    vi.stubGlobal("STAT_PICTURES", ids);
    const state = startGame(0),
      hero = state.heroes[0];
    if (hero === undefined) throw new Error("нет героя");
    const render = (level: number) =>
      renderToStaticMarkup(
        createElement(HeroWindow, {
          state,
          hero: { ...hero, level },
          onClose: () => {},
        }),
      ).replaceAll("<!-- -->", "");
    const html = render(hero.level);
    for (const id of ids) {
      expect(html).toContain(`assets/ui/stat-${id}.png`);
      expect(html).toContain(`data-stat="${id}"`);
    }
    for (const label of [
      "Уровень:",
      "Опыт:",
      "До следующего уровня:",
      "Атака:",
      "Защита:",
      "Сила магии:",
      "Знание:",
      "Мана:",
    ])
      expect(html).toContain(label);
    expect(html).toContain(`Атака: ${hero.attack}`);
    expect(html).toContain(`Мана: ${hero.mana} из`);
    expect(render(MAX_LEVEL)).toContain("Уровень наибольший");
  });
});

it("показывает шкалу доли опыта и убирает её на максимальном уровне", () => {
  const state = startGame(0),
    hero = state.heroes[0];
  if (hero === undefined) throw new Error("нет героя");
  const html = renderToStaticMarkup(
    createElement(HeroWindow, {
      state,
      hero: { ...hero, level: 2, experience: 1500 },
      onClose: () => {},
    }),
  );
  expect(html).toContain('role="progressbar"');
  expect(html).toContain('aria-valuenow="50"');
  expect(html).toContain('aria-valuetext="Опыт: 1500; до следующего уровня осталось 500"');
  expect(html).toContain('style="width:50%"');
  expect(html).toContain("До следующего уровня: 500");

  const maximum = renderToStaticMarkup(
    createElement(HeroWindow, {
      state,
      hero: { ...hero, level: MAX_LEVEL },
      onClose: () => {},
    }),
  );
  expect(maximum).not.toContain('role="progressbar"');
  expect(maximum).toContain("Уровень наибольший");
});
