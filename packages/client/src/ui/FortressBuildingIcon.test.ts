import { describe, expect, it } from "vitest";
import { buildingIcon } from "./BuildingIcon.tsx";

describe("изображения жилищ Крепости", () => {
  it("семь базовых жилищ выбираются по точному ID", () => {
    const available = [
      "gnoll-hut",
      "lizard-pool",
      "serpentfly-swamp",
      "basilisk-pit",
      "gorgon-temple",
      "bogwyvern-cliff",
      "hydra-marsh",
    ];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("../hydra-marsh", ["../hydra-marsh"])).toBeUndefined();
  });

  it("первые три улучшения выбираются отдельно от базовых жилищ", () => {
    const bases = ["gnoll-hut", "lizard-pool", "serpentfly-swamp"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../gnoll-hut-up", ["../gnoll-hut-up"])).toBeUndefined();
    expect(buildingIcon("basilisk-pit-up", available)).toBeUndefined();
  });
  it("оставшиеся четыре улучшения выбираются по точному ID", () => {
    const bases = ["basilisk-pit", "gorgon-temple", "bogwyvern-cliff", "hydra-marsh"];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../hydra-marsh-up", ["../hydra-marsh-up"])).toBeUndefined();
  });
});
