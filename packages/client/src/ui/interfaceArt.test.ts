import { describe, expect, it } from "vitest";
import { heroPortrait } from "./heroPortrait.ts";
import { townBackdrop } from "./townBackdrop.ts";

describe("необязательная графика интерфейса", () => {
  it("портрет только у нужного героя и только при наличии файла", () => {
    expect(heroPortrait("ratibor", [])).toBeUndefined();
    expect(heroPortrait("velena", ["ratibor"])).toBeUndefined();
    expect(heroPortrait("ratibor", ["ratibor"])).toMatch(/assets\/ui\/ratibor-portrait\.jpg$/);
  });

  it("город другой фракции или без файла не получает чужой фон", () => {
    expect(townBackdrop("castle", [])).toBeUndefined();
    expect(townBackdrop("glade", ["castle"])).toBeUndefined();
    expect(townBackdrop("castle", ["castle"])?.backgroundImage).toContain(
      "assets/ui/castle-town.jpg",
    );
  });
});
