import { describe, expect, it } from "vitest";
import { buildingIcon } from "./BuildingIcon.tsx";

describe("изображения жилищ Цитадели", () => {
  it("первые четыре жилища выбираются по точному ID", () => {
    const available = ["goblin-camp", "wolfrider-pen", "orc-hut", "ogre-mound"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../ogre-mound", ["../ogre-mound"])).toBeUndefined();
  });

  it("остальные три базовых жилища выбираются по точному ID", () => {
    const available = ["roc-nest", "cyclop-cave", "behemoth-den"];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
  });

  it("семь улучшений выбираются отдельно от базовых жилищ", () => {
    const bases = [
      "goblin-camp",
      "wolfrider-pen",
      "orc-hut",
      "ogre-mound",
      "roc-nest",
      "cyclop-cave",
      "behemoth-den",
    ];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../behemoth-den-up", ["../behemoth-den-up"])).toBeUndefined();
  });
});
