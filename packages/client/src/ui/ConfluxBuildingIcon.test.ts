import { describe, expect, it } from "vitest";
import { buildingIcon } from "./BuildingIcon.tsx";

describe("изображения жилищ Согласия", () => {
  it("первые шесть базовых жилищ выбираются по точному ID", () => {
    const available = [
      "pixie-ring",
      "air-temple",
      "water-temple",
      "earth-temple",
      "fire-temple",
      "spirit-temple",
    ];
    for (const id of available) {
      expect(buildingIcon(id, available)).toMatch(new RegExp(`assets/ui/building-${id}\\.png$`));
      expect(buildingIcon(id, [])).toBeUndefined();
      expect(buildingIcon(`${id}-up`, available)).toBeUndefined();
    }
    expect(buildingIcon("phoenix-nest", available)).toBeUndefined();
    expect(buildingIcon("../pixie-ring", ["../pixie-ring"])).toBeUndefined();
  });
  it("гнездо феникса выбирается по точному ID", () => {
    expect(buildingIcon("phoenix-nest", ["phoenix-nest"])).toMatch(
      /assets\/ui\/building-phoenix-nest\.png$/,
    );
    expect(buildingIcon("phoenix-nest", [])).toBeUndefined();
    expect(buildingIcon("phoenix-nest-up", ["phoenix-nest"])).toBeUndefined();
  });

  it("семь улучшений выбираются отдельно от базовых жилищ", () => {
    const bases = [
      "pixie-ring",
      "air-temple",
      "water-temple",
      "earth-temple",
      "fire-temple",
      "spirit-temple",
      "phoenix-nest",
    ];
    const available = [...bases, ...bases.map((id) => `${id}-up`)];
    for (const base of bases) {
      expect(buildingIcon(`${base}-up`, available)).toMatch(
        new RegExp(`assets/ui/building-${base}-up\\.png$`),
      );
      expect(buildingIcon(`${base}-up`, bases)).toBeUndefined();
      expect(buildingIcon(base, [`${base}-up`])).toBeUndefined();
    }
    expect(buildingIcon("../phoenix-nest-up", ["../phoenix-nest-up"])).toBeUndefined();
  });
});
