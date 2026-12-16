import { townOf } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { mapIndexOf, startGame } from "../game/maps.ts";
import { createSession } from "../game/session.ts";
import { TownTavern } from "./TownTavern.tsx";

it("портреты не заменяют имена, описания и условия найма", () => {
  const state = startGame(mapIndexOf("test-town"));
  const town = townOf(state, 0);
  if (town === undefined) throw new Error("нет города");
  const html = renderToStaticMarkup(
    createElement(TownTavern, { state, town, session: createSession(state) }),
  );
  const offers = state.players[0]?.tavern ?? [];
  expect(offers).toHaveLength(2);
  for (const offer of offers) {
    const name = state.heroKinds.find((hero) => hero.id === offer.kind)?.name;
    if (name === undefined) throw new Error("нет героя");
    expect(html).toContain(name);
  }
  expect(html.match(/class="hero-portrait tavern-portrait" aria-hidden="true"/g)).toHaveLength(2);
  expect(html).toContain("У вас уже есть герой");
  expect(html).toContain("армия:");
  expect(html).not.toContain("Нанять —");
});

it("условия найма остаются доступными при отсутствии героя", () => {
  const initial = startGame(mapIndexOf("test-town"));
  const town = townOf(initial, 0);
  if (town === undefined) throw new Error("нет города");
  const state = { ...initial, heroes: [] };
  const html = renderToStaticMarkup(
    createElement(TownTavern, { state, town, session: createSession(state) }),
  );
  expect(html.match(/Нанять — 2500 золота/g)).toHaveLength(2);
  expect(html).not.toContain('disabled=""');
  const poor = {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      resources: { ...player.resources, gold: 0 },
    })),
  };
  const poorHtml = renderToStaticMarkup(
    createElement(TownTavern, { state: poor, town, session: createSession(poor) }),
  );
  expect(poorHtml.match(/disabled=""/g)).toHaveLength(2);
  expect(poorHtml).toContain("не хватает: золото 2500");
});
