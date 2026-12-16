import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { startGame } from "../game/maps.ts";
import { LevelIntro } from "./LevelIntro.tsx";

afterEach(() => vi.unstubAllGlobals());
it("портрет и четыре характеристики выбираются по нужному событию и уровню", () => {
  vi.stubGlobal("HERO_PORTRAITS", ["ratibor"]);
  vi.stubGlobal("STAT_PICTURES", ["attack", "defense", "spell-power", "knowledge"]);
  const state = startGame(0),
    first = state.heroes[0];
  if (first === undefined) throw new Error("нет героя");
  const hero = { ...first, level: 3, skillsOwed: 1 };
  for (const [stat, icon, label] of [
    ["attack", "attack", "Атака"],
    ["defense", "defense", "Защита"],
    ["spellPower", "spell-power", "Сила магии"],
    ["knowledge", "knowledge", "Знание"],
  ] as const) {
    const levelUps = [
      { heroId: hero.id, level: 3, stat: "attack" as const },
      { heroId: hero.id, level: 2, stat },
    ];
    const html = renderToStaticMarkup(createElement(LevelIntro, { state, hero, levelUps }));
    expect(html).toContain("ratibor-portrait.jpg");
    expect(html).toContain(`stat-${icon}.png`);
    expect(html).toContain(`${label} +1. Выберите навык`);
    expect(html).toContain("Ратибор");
  }
  const missing = renderToStaticMarkup(createElement(LevelIntro, { state, hero, levelUps: [] }));
  expect(missing).toContain("Выберите навык");
  expect(missing).not.toContain("hero-stat-icon");
  vi.stubGlobal("HERO_PORTRAITS", []);
  const fallback = renderToStaticMarkup(createElement(LevelIntro, { state, hero, levelUps: [] }));
  expect(fallback).toContain(">Р</div>");
  expect(fallback).toContain("Ратибор");
});
