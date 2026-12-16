import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startGame } from "../game/maps.ts";
import { HeroWindow } from "./HeroWindow.tsx";
import { SkillIcon, skillIcon } from "./SkillIcon.tsx";

const schools = ["fire-magic", "water-magic", "earth-magic", "air-magic"];

afterEach(() => vi.unstubAllGlobals());

describe("необязательные значки навыков", () => {
  it("четыре школы ищутся по точному безопасному ID и только при наличии файла", () => {
    for (const id of schools) {
      expect(skillIcon(id, schools)).toMatch(new RegExp(`assets/ui/skill-${id}\\.png$`));
      expect(skillIcon(id, [])).toBeUndefined();
      expect(skillIcon(`${id}-other`, schools)).toBeUndefined();
    }
    expect(skillIcon("wisdom", schools)).toBeUndefined();
    expect(skillIcon("../fire-magic", ["../fire-magic"])).toBeUndefined();
  });

  it("шесть новых значков выбираются по точному ID, а не по похожим именам", () => {
    const more = ["wisdom", "mysticism", "intelligence", "sorcery", "logistics", "luck"];
    for (const id of more) {
      expect(skillIcon(id, more)).toMatch(new RegExp(`assets/ui/skill-${id}\\.png$`));
      expect(skillIcon(id, [])).toBeUndefined();
      expect(skillIcon(`${id}-other`, more)).toBeUndefined();
    }
    expect(skillIcon("leadership", more)).toBeUndefined();
    expect(skillIcon("../wisdom", ["../wisdom"])).toBeUndefined();
  });

  it("оставшиеся семь навыков ищутся по точному безопасному ID", () => {
    const more = [
      "leadership",
      "offence",
      "armorer",
      "archery",
      "learning",
      "estates",
      "ballistics",
    ];
    for (const id of more) {
      expect(skillIcon(id, more)).toMatch(new RegExp(`assets/ui/skill-${id}\\.png$`));
      expect(skillIcon(id, [])).toBeUndefined();
      expect(skillIcon(`${id}-other`, more)).toBeUndefined();
    }
    expect(skillIcon("../armorer", ["../armorer"])).toBeUndefined();
  });

  it("без файла не создаёт запрос; картинка декоративна и оставляет букву при ошибке", () => {
    vi.stubGlobal("SKILL_PICTURES", []);
    expect(
      renderToStaticMarkup(createElement(SkillIcon, { id: "fire-magic", name: "Магия" })),
    ).toBe("");
    vi.stubGlobal("SKILL_PICTURES", schools);
    const html = renderToStaticMarkup(
      createElement(SkillIcon, { id: "fire-magic", name: "Магия" }),
    );
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('alt=""');
    expect(html).toContain("М<img");
    expect(html).toContain("assets/ui/skill-fire-magic.png");
  });

  it("окно героя сохраняет названия и уровни навыков с рисунком и без него", () => {
    vi.stubGlobal("SKILL_PICTURES", schools);
    const state = startGame(0);
    const original = state.heroes[0];
    if (original === undefined) throw new Error("нет героя");
    const hero = {
      ...original,
      skills: [
        { id: "fire-magic" as const, level: 2 as const },
        { id: "wisdom" as const, level: 1 as const },
      ],
    };
    const html = renderToStaticMarkup(
      createElement(HeroWindow, { state, hero, onClose: () => {} }),
    );
    expect(html).toContain("Магия огня (продвинутый)");
    expect(html).toContain("Мудрость (базовый)");
    expect(html).toContain("assets/ui/skill-fire-magic.png");
    expect(html).not.toContain("assets/ui/skill-wisdom.png");
  });
});
