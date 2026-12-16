import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SpellIcon, spellIcon } from "./SpellIcon.tsx";

const ids = [
  "magic-arrow",
  "shield",
  "protection-from-fire",
  "protection-from-water",
  "dispel",
  "cure",
  "bless",
  "visions",
  "disguise",
  "town-portal",
];

afterEach(() => vi.unstubAllGlobals());

describe("необязательные значки заклинаний", () => {
  it("выбирает каждый рисунок только по точному безопасному ID", () => {
    for (const id of ids) {
      expect(spellIcon(id, ids)).toMatch(new RegExp(`assets/ui/spell-${id}\\.png$`));
      expect(spellIcon(id, [])).toBeUndefined();
      expect(spellIcon(`${id}-other`, ids)).toBeUndefined();
    }
    expect(spellIcon("../shield", ["../shield"])).toBeUndefined();
  });

  it("следующие десять боевых значков тоже выбираются строго по ID", () => {
    const more = [
      "curse",
      "bloodlust",
      "stone-skin",
      "haste",
      "slow",
      "ice-bolt",
      "lightning-bolt",
      "protection-from-air",
      "precision",
      "weakness",
    ];
    for (const id of more) {
      expect(spellIcon(id, more)).toMatch(new RegExp(`assets/ui/spell-${id}\\.png$`));
      expect(spellIcon(id, [])).toBeUndefined();
      expect(spellIcon(`${id}-other`, more)).toBeUndefined();
    }
    expect(spellIcon("disrupting-ray", more)).toBeUndefined();
    expect(spellIcon("../haste", ["../haste"])).toBeUndefined();
  });

  it("новые значки второго и третьего кругов выбираются по точному ID", () => {
    const more = [
      "disrupting-ray",
      "fortune",
      "blind",
      "remove-obstacle",
      "quicksand",
      "fire-wall",
      "air-shield",
      "protection-from-earth",
      "mirth",
      "misfortune",
    ];
    for (const id of more) {
      expect(spellIcon(id, more)).toMatch(new RegExp(`assets/ui/spell-${id}\\.png$`));
      expect(spellIcon(id, [])).toBeUndefined();
      expect(spellIcon(`${id}-other`, more)).toBeUndefined();
    }
    expect(spellIcon("prayer", more)).toBeUndefined();
    expect(spellIcon("../blind", ["../blind"])).toBeUndefined();
  });

  it("оставшиеся значки третьего круга и молитва выбираются по точному ID", () => {
    const more = [
      "frost-ring",
      "fireball",
      "forgetfulness",
      "anti-magic",
      "hypnotize",
      "force-field",
      "earthquake",
      "teleport",
      "land-mine",
      "prayer",
    ];
    for (const id of more) {
      expect(spellIcon(id, more)).toMatch(new RegExp(`assets/ui/spell-${id}\\.png$`));
      expect(spellIcon(id, [])).toBeUndefined();
      expect(spellIcon(`${id}-other`, more)).toBeUndefined();
    }
    expect(spellIcon("sorrow", more)).toBeUndefined();
    expect(spellIcon("../fireball", ["../fireball"])).toBeUndefined();
  });

  it("десять новых значков четвёртого круга выбираются по точному ID", () => {
    const more = [
      "sorrow",
      "inferno",
      "meteor-shower",
      "chain-lightning",
      "armageddon",
      "frenzy",
      "counterstrike",
      "fire-shield",
      "berserk",
      "resurrection",
    ];
    for (const id of more) {
      expect(spellIcon(id, more)).toMatch(new RegExp(`assets/ui/spell-${id}\\.png$`));
      expect(spellIcon(id, [])).toBeUndefined();
      expect(spellIcon(`${id}-other`, more)).toBeUndefined();
    }
    expect(spellIcon("clone", more)).toBeUndefined();
    expect(spellIcon("../inferno", ["../inferno"])).toBeUndefined();
  });

  it("оставшиеся четыре значка выбираются по точному ID", () => {
    const more = ["clone", "implosion", "magic-mirror", "sacrifice"];
    for (const id of more) {
      expect(spellIcon(id, more)).toMatch(new RegExp(`assets/ui/spell-${id}\\.png$`));
      expect(spellIcon(id, [])).toBeUndefined();
      expect(spellIcon(`${id}-other`, more)).toBeUndefined();
    }
    expect(spellIcon("../clone", ["../clone"])).toBeUndefined();
  });

  it("без рисунка не создаёт запрос и оставляет строку текстовой", () => {
    vi.stubGlobal("SPELL_PICTURES", []);
    expect(renderToStaticMarkup(createElement(SpellIcon, { id: "shield", name: "Щит" }))).toBe("");
  });

  it("рисунок декоративный, буква остаётся для ошибки загрузки", () => {
    vi.stubGlobal("SPELL_PICTURES", ["shield"]);
    const html = renderToStaticMarkup(createElement(SpellIcon, { id: "shield", name: "Щит" }));
    expect(html).toContain('class="spell-icon"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('alt=""');
    expect(html).toContain("Щ<img");
    expect(html).toContain("assets/ui/spell-shield.png");
  });
});
