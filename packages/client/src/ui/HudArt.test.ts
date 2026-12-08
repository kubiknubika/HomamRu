import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HudHeroIcon, HudIcon, hudIcon } from "./HudArt.tsx";

afterEach(() => vi.unstubAllGlobals());

describe("необязательные изображения панели карты", () => {
  it("выбирает только безопасные и имеющиеся точные имена", () => {
    const names = [
      "calendar",
      "movement",
      "legend",
      "town",
      "spellbook",
      "end-day",
      "battle-wait",
      "battle-defend",
      "battle-flee",
      "battle-journal",
      "battle-cancel",
    ];
    for (const id of names) expect(hudIcon(id, names)).toContain(`assets/ui/hud-${id}.png`);
    expect(hudIcon("end-day", ["calendar"])).toBeUndefined();
    expect(hudIcon("../calendar", ["../calendar"])).toBeUndefined();
    expect(hudIcon("Calendar", ["Calendar"])).toBeUndefined();
    expect(hudIcon("calendar", [])).toBeUndefined();
  });

  it("показывает декоративный значок без добавления текста или доступного имени", () => {
    vi.stubGlobal("HUD_PICTURES", ["calendar", "town"]);
    const html = renderToStaticMarkup(createElement(HudIcon, { id: "calendar" }));
    expect(html).toContain("assets/ui/hud-calendar.png");
    expect(html).toContain('alt=""');
    expect(html).toContain('aria-hidden="true"');
    expect(renderToStaticMarkup(createElement(HudIcon, { id: "movement" }))).toBe("");
  });

  it("портрет кнопки следует именно активному виду героя, не подменяя неизвестные", () => {
    vi.stubGlobal("HERO_PORTRAITS", ["ratibor", "velena"]);
    const ratibor = renderToStaticMarkup(createElement(HudHeroIcon, { kind: "ratibor" }));
    const velena = renderToStaticMarkup(createElement(HudHeroIcon, { kind: "velena" }));
    expect(ratibor).toContain("ratibor-portrait.jpg");
    expect(ratibor).not.toContain("velena-portrait.jpg");
    expect(velena).toContain("velena-portrait.jpg");
    expect(renderToStaticMarkup(createElement(HudHeroIcon, { kind: "unknown" }))).toBe("");
    expect(renderToStaticMarkup(createElement(HudHeroIcon, { kind: "../ratibor" }))).toBe("");
  });
});
