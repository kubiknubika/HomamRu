import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BuildingIcon, buildingIcon } from "./BuildingIcon.tsx";

describe("необязательные изображения построек", () => {
  it("только имеющийся файл с безопасным точным ID", () => {
    const available = ["tavern", "town-hall", "fort"];
    expect(buildingIcon("tavern", available)).toMatch(/assets\/ui\/building-tavern\.png$/);
    expect(buildingIcon("town-hall", available)).toMatch(/assets\/ui\/building-town-hall\.png$/);
    expect(buildingIcon("fort", available)).toMatch(/assets\/ui\/building-fort\.png$/);
    expect(buildingIcon("castle", available)).toBeUndefined();
    expect(buildingIcon("tavern", [])).toBeUndefined();
    expect(buildingIcon("../tavern", ["../tavern"])).toBeUndefined();
  });

  it("цитадель, замок и кузница получают разные изображения по точному ID", () => {
    const available = ["citadel", "castle", "smithy"];
    expect(buildingIcon("citadel", available)).toMatch(/assets\/ui\/building-citadel\.png$/);
    expect(buildingIcon("castle", available)).toMatch(/assets\/ui\/building-castle\.png$/);
    expect(buildingIcon("smithy", available)).toMatch(/assets\/ui\/building-smithy\.png$/);
    expect(buildingIcon("fort", available)).toBeUndefined();
    expect(buildingIcon("citadel", [])).toBeUndefined();
    expect(buildingIcon("../castle", ["../castle"])).toBeUndefined();
  });

  it("рынок и каждый уровень гильдии находят только свой файл", () => {
    const available = [
      "market",
      "mage-guild",
      "mage-guild-2",
      "mage-guild-3",
      "mage-guild-4",
      "mage-guild-5",
    ];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
    }
    expect(buildingIcon("mage-guild-6", available)).toBeUndefined();
    expect(buildingIcon("../market", ["../market"])).toBeUndefined();
  });

  it("три жилища людей находят свои изображения, а не чужие или улучшенные", () => {
    const available = ["militia-yard", "slinger-range", "barracks"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../barracks", ["../barracks"])).toBeUndefined();
  });

  it("остальные жилища людей ищутся отдельно от своих улучшений", () => {
    const available = ["falcon-tower", "stables", "champion-hall", "griffin-tower"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../stables", ["../stables"])).toBeUndefined();
  });

  it("четыре улучшенных жилища не подменяют базовые изображения", () => {
    const bases = ["militia-yard", "slinger-range", "barracks", "falcon-tower"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../barracks-up", ["../barracks-up"])).toBeUndefined();
  });

  it("оставшиеся улучшения жилищ людей находят только свои файлы", () => {
    const bases = ["stables", "champion-hall", "griffin-tower"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../griffin-tower-up", ["../griffin-tower-up"])).toBeUndefined();
  });

  it("первые четыре жилища Чащи выбираются по точному ID", () => {
    const available = ["kentaur-glade", "huntress-lodge", "eagle-aerie", "ent-grove"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("warden-hall", available)).toBeUndefined();
    expect(buildingIcon("../ent-grove", ["../ent-grove"])).toBeUndefined();
  });

  it("остальные жилища Чащи не подменяют улучшения", () => {
    const available = ["warden-hall", "wyvern-cliff", "aurochs-pen"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../wyvern-cliff", ["../wyvern-cliff"])).toBeUndefined();
  });

  it("первые улучшения Чащи выбираются отдельно от базовых жилищ", () => {
    const bases = ["kentaur-glade", "huntress-lodge", "eagle-aerie", "ent-grove"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../ent-grove-up", ["../ent-grove-up"])).toBeUndefined();
  });

  it("остальные улучшения Чащи выбираются отдельно от базовых жилищ", () => {
    const bases = ["warden-hall", "wyvern-cliff", "aurochs-pen"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../wyvern-cliff-up", ["../wyvern-cliff-up"])).toBeUndefined();
  });

  it("первые четыре жилища Башни выбираются по точному ID", () => {
    const available = ["gnome-hill", "gargoyle-roost", "golem-workshop", "mage-tower"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("mage-guild", available)).toBeUndefined();
    expect(buildingIcon("../mage-tower", ["../mage-tower"])).toBeUndefined();
  });

  it("остальные базовые жилища Башни выбираются по точному ID", () => {
    const available = ["genie-lamp", "naga-temple", "giant-hall"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../giant-hall", ["../giant-hall"])).toBeUndefined();
  });

  it("первые улучшения Башни выбираются отдельно от базовых жилищ", () => {
    const bases = ["gnome-hill", "gargoyle-roost", "golem-workshop", "mage-tower"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../mage-tower-up", ["../mage-tower-up"])).toBeUndefined();
  });

  it("остальные улучшения Башни выбираются отдельно от базовых жилищ", () => {
    const bases = ["genie-lamp", "naga-temple", "giant-hall"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../giant-hall-up", ["../giant-hall-up"])).toBeUndefined();
  });

  it("первые четыре жилища Инферно выбираются по точному ID", () => {
    const available = ["imp-hovel", "demonling-pit", "hound-kennel", "horned-tower"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../horned-tower", ["../horned-tower"])).toBeUndefined();
  });

  it("остальные базовые жилища Инферно выбираются по точному ID", () => {
    const available = ["fiend-gate", "efreet-forge", "archfiend-throne"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../fiend-gate", ["../fiend-gate"])).toBeUndefined();
  });

  it("первые улучшения Инферно выбираются отдельно от базовых жилищ", () => {
    const bases = ["imp-hovel", "demonling-pit", "hound-kennel", "horned-tower"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../horned-tower-up", ["../horned-tower-up"])).toBeUndefined();
  });

  it("остальные улучшения Инферно выбираются отдельно от базовых жилищ", () => {
    const bases = ["fiend-gate", "efreet-forge", "archfiend-throne"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../archfiend-throne-up", ["../archfiend-throne-up"])).toBeUndefined();
  });

  it("первые четыре жилища Подземелья выбираются по точному ID", () => {
    const available = ["troglodyte-cave", "harpy-nest", "eye-tower", "medusa-temple"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../eye-tower", ["../eye-tower"])).toBeUndefined();
  });

  it("остальные базовые жилища Подземелья выбираются по точному ID", () => {
    const available = ["minotaur-labyrinth", "manticore-den", "dragon-lair"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../dragon-lair", ["../dragon-lair"])).toBeUndefined();
  });

  it("первые улучшения Подземелья выбираются отдельно от базовых жилищ", () => {
    const bases = ["troglodyte-cave", "harpy-nest", "eye-tower", "medusa-temple"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../eye-tower-up", ["../eye-tower-up"])).toBeUndefined();
  });

  it("остальные улучшения Подземелья выбираются отдельно от базовых жилищ", () => {
    const bases = ["minotaur-labyrinth", "manticore-den", "dragon-lair"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../dragon-lair-up", ["../dragon-lair-up"])).toBeUndefined();
  });

  it("первые четыре жилища Некрополя выбираются по точному ID", () => {
    const available = ["skeleton-pit", "zombie-yard", "wight-crypt", "vampire-crypt"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../vampire-crypt", ["../vampire-crypt"])).toBeUndefined();
  });

  it("остальные базовые жилища Некрополя выбираются по точному ID", () => {
    const available = ["lich-tower", "deathknight-hall", "bonedragon-lair"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../bonedragon-lair", ["../bonedragon-lair"])).toBeUndefined();
  });

  it("первые улучшения Некрополя выбираются отдельно от базовых жилищ", () => {
    const bases = ["skeleton-pit", "zombie-yard", "wight-crypt", "vampire-crypt"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../vampire-crypt-up", ["../vampire-crypt-up"])).toBeUndefined();
  });

  it("остальные улучшения Некрополя выбираются отдельно от базовых жилищ", () => {
    const bases = ["lich-tower", "deathknight-hall", "bonedragon-lair"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../bonedragon-lair-up", ["../bonedragon-lair-up"])).toBeUndefined();
  });

  it("неизвестная постройка не создаёт запрос и сохраняет текстовую строку", () => {
    expect(
      renderToStaticMarkup(createElement(BuildingIcon, { id: "unknown", name: "Башня" })),
    ).toBe("");
  });
});
