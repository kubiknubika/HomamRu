import { townOf } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { mapIndexOf, startGame } from "../game/maps.ts";
import { createSession } from "../game/session.ts";
import { TownArmies } from "./TownArmies.tsx";

it("рисунки не заменяют подписи отрядов и запрет переноса последнего", () => {
  const initial = startGame(mapIndexOf("test-town"));
  const originalTown = townOf(initial, 0);
  const originalHero = initial.heroes[0];
  if (originalTown === undefined || originalHero === undefined)
    throw new Error("нет города или героя");
  const town = { ...originalTown, garrison: [{ creature: "slinger", count: 3 }] };
  const state = { ...initial, heroes: [{ ...originalHero, x: town.x, y: town.y }] };
  const html = renderToStaticMarkup(
    createElement(TownArmies, { state, town, session: createSession(state) }),
  );
  expect(html).toContain('aria-hidden="true"');
  expect(html).toContain('class="town-army town-army-garrison"');
  expect(html).toContain('class="town-army town-army-hero"');
  expect(html).toContain("Пращник 3 → герою");
  expect(html).toContain("Ополченец 10 → в гарнизон");
  expect(html).toMatch(/class="town-button town-stack" disabled=""/);
  expect(html.match(/class="creature-portrait"/g)).toHaveLength(2);
});
