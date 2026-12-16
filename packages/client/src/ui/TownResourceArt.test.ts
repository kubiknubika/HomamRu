import { RESOURCES, townOf } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RESOURCE_NAMES } from "../game/captions.ts";
import { mapIndexOf, startGame } from "../game/maps.ts";
import { createSession } from "../game/session.ts";
import { amountsText } from "../game/townTexts.ts";
import { ResourceAmountsView } from "./Resources.tsx";
import { TownMarket } from "./TownMarket.tsx";
import { TownGuild } from "./TownGuild.tsx";

afterEach(() => vi.unstubAllGlobals());

describe("ресурсы в ценах и на рынке", () => {
  it("цена сохраняет текст, порядок и пропускает пустые значения", () => {
    const amounts = { gold: 500, wood: 5, ore: 0, mercury: 3, gems: 1 };
    const html = renderToStaticMarkup(
      createElement(ResourceAmountsView, { amounts, style: "classic" }),
    );
    const text = html.replace(/<[^>]*>/g, "");
    expect(text).toBe(amountsText(amounts));
    expect(html.match(/<svg/g)).toHaveLength(4);
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(4);
    expect(
      renderToStaticMarkup(createElement(ResourceAmountsView, { amounts: {}, style: "classic" })),
    ).toBe("бесплатно");
  });

  it("на рынке сохраняются 14 названий, выделение, курс и кнопка обмена", () => {
    const state = startGame(mapIndexOf("test-town")),
      town = townOf(state, 0);
    if (town === undefined) throw new Error("нет города");
    const html = renderToStaticMarkup(
      createElement(TownMarket, { state, town, session: createSession(state) }),
    );
    expect(html.match(/class="town-button town-resource-button/g)).toHaveLength(14);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(12);
    expect(html).toContain('class="town-picker town-picker-give"');
    expect(html).toContain('class="town-picker town-picker-want"');
    for (const resource of RESOURCES) {
      expect(html.match(new RegExp(`>${RESOURCE_NAMES[resource]}</span>`, "g"))).toHaveLength(2);
    }
    expect(html).toContain("Курс:");
    expect(html).toContain("Обменять");
  });

  it("все семь ресурсов, нулевые и отрицательные значения обрабатываются так же, как текст цены", () => {
    const amounts = { gold: 1, wood: 2, ore: 3, mercury: 4, sulfur: 5, crystal: 6, gems: 7 };
    const html = renderToStaticMarkup(
      createElement(ResourceAmountsView, { amounts, style: "classic" }),
    );
    expect(html.replace(/<[^>]*>/g, "")).toBe(amountsText(amounts));
    expect(html.match(/<svg/g)).toHaveLength(7);
    const empty = { gold: 0, wood: -1 };
    expect(
      renderToStaticMarkup(
        createElement(ResourceAmountsView, { amounts: empty, style: "classic" }),
      ),
    ).toBe(amountsText(empty));
  });

  it("недоступный обмен и покупка книги сохраняют текстовые условия", () => {
    const initial = startGame(mapIndexOf("test-town")),
      town = townOf(initial, 0),
      hero = initial.heroes[0];
    if (town === undefined || hero === undefined) throw new Error("нет города или героя");
    const poor = {
      ...initial,
      players: initial.players.map((player) => ({
        ...player,
        resources: { ...player.resources, gold: 0 },
      })),
    };
    const market = renderToStaticMarkup(
      createElement(TownMarket, { state: poor, town, session: createSession(poor) }),
    );
    expect(market).toContain("Не хватает:");
    expect(market).not.toContain("Обменять");
    const state = { ...initial, heroes: [{ ...hero, x: town.x, y: town.y, book: false }] };
    const guild = renderToStaticMarkup(
      createElement(TownGuild, { state, town, session: createSession(state) }),
    );
    expect(guild).toContain("Купить книгу —");
    expect(guild).toContain("золота");
    expect(guild).toContain('aria-hidden="true"');
    const poorWithHero = { ...poor, heroes: state.heroes };
    const poorGuild = renderToStaticMarkup(
      createElement(TownGuild, { state: poorWithHero, town, session: createSession(poorWithHero) }),
    );
    expect(poorGuild).toContain("не хватает золота");
    expect(poorGuild).not.toContain("Купить книгу");
  });

  it("выбранный рисунок и запасной SVG не заменяют цену", () => {
    vi.stubGlobal("RESOURCE_ASSETS", ["resources/fivem/gold.png"]);
    vi.stubGlobal("MAP_ASSETS", []);
    const html = renderToStaticMarkup(
      createElement(ResourceAmountsView, { amounts: { gold: 5, wood: 3 }, style: "fivem" }),
    );
    expect(html).toContain("resources/fivem/gold.png");
    expect(html).toContain("золото 5");
    expect(html).toContain("дерево 3");
    expect(html.match(/<svg/g)).toHaveLength(1);
  });
});
