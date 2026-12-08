import { describe, expect, it } from "vitest";
import { heroPortrait } from "./heroPortrait.ts";
import { townBackdrop } from "./townBackdrop.ts";

describe("необязательная графика интерфейса", () => {
  it("портрет только у нужного героя и только при наличии файла", () => {
    expect(heroPortrait("ratibor", [])).toBeUndefined();
    expect(heroPortrait("velena", ["ratibor"])).toBeUndefined();
    expect(heroPortrait("ratibor", ["ratibor"])).toMatch(/assets\/ui\/ratibor-portrait\.jpg$/);
    expect(heroPortrait("velena", ["velena", "ratibor"])).toMatch(
      /assets\/ui\/velena-portrait\.jpg$/,
    );
    expect(heroPortrait("velena", [])).toBeUndefined();
    expect(heroPortrait("milava", ["velena", "ratibor"])).toBeUndefined();
    expect(heroPortrait("../velena", ["../velena"])).toBeUndefined();
    expect(heroPortrait("hero-new", ["hero-new"])).toMatch(/assets\/ui\/hero-new-portrait\.jpg$/);
  });

  it("портрет Горислава выбирается по точному ID и не подменяет других героев", () => {
    expect(heroPortrait("gorislav", ["ratibor", "velena", "gorislav"])).toMatch(
      /assets\/ui\/gorislav-portrait\.jpg$/,
    );
    expect(heroPortrait("gorislav", ["ratibor", "velena"])).toBeUndefined();
    expect(heroPortrait("milava", ["gorislav"])).toBeUndefined();
    expect(heroPortrait("gorislav", [])).toBeUndefined();
  });

  it("портрет Милавы выбирается по точному ID и не подменяет других героев", () => {
    expect(heroPortrait("milava", ["ratibor", "velena", "gorislav", "milava"])).toMatch(
      /assets\/ui\/milava-portrait\.jpg$/,
    );
    expect(heroPortrait("milava", ["ratibor", "velena", "gorislav"])).toBeUndefined();
    expect(heroPortrait("zhdana", ["milava"])).toBeUndefined();
    expect(heroPortrait("milava", [])).toBeUndefined();
  });

  it("портрет Светозара выбирается по точному ID и не подменяет других героев", () => {
    expect(
      heroPortrait("svetozar", ["ratibor", "velena", "gorislav", "milava", "svetozar"]),
    ).toMatch(/assets\/ui\/svetozar-portrait\.jpg$/);
    expect(heroPortrait("svetozar", ["ratibor", "milava"])).toBeUndefined();
    expect(heroPortrait("zhdana", ["svetozar"])).toBeUndefined();
    expect(heroPortrait("svetozar", [])).toBeUndefined();
  });

  it("портрет Жданы выбирается по точному ID и не подменяет других героев", () => {
    expect(
      heroPortrait("zhdana", ["ratibor", "velena", "gorislav", "milava", "svetozar", "zhdana"]),
    ).toMatch(/assets\/ui\/zhdana-portrait\.jpg$/);
    expect(heroPortrait("zhdana", ["ratibor", "milava", "svetozar"])).toBeUndefined();
    expect(heroPortrait("unknown", ["zhdana"])).toBeUndefined();
    expect(heroPortrait("zhdana", [])).toBeUndefined();
  });

  it("фон Башни выбирается по точной фракции, без него остаётся заглушка", () => {
    expect(townBackdrop("tower", ["castle", "glade", "tower"])?.backgroundImage).toContain(
      "assets/ui/tower-town.jpg",
    );
    expect(townBackdrop("tower", ["castle", "glade"])).toBeUndefined();
    expect(townBackdrop("inferno", ["tower"])).toBeUndefined();
    expect(townBackdrop("tower", [])).toBeUndefined();
  });

  it("фон Инферно выбирается по точной фракции, без него остаётся заглушка", () => {
    expect(
      townBackdrop("inferno", ["castle", "glade", "tower", "inferno"])?.backgroundImage,
    ).toContain("assets/ui/inferno-town.jpg");
    expect(townBackdrop("inferno", ["castle", "glade", "tower"])).toBeUndefined();
    expect(townBackdrop("dungeon", ["inferno"])).toBeUndefined();
    expect(townBackdrop("inferno", [])).toBeUndefined();
  });

  it("фон Подземелья выбирается по точной фракции, без него остаётся заглушка", () => {
    expect(
      townBackdrop("dungeon", ["castle", "glade", "tower", "inferno", "dungeon"])?.backgroundImage,
    ).toContain("assets/ui/dungeon-town.jpg");
    expect(townBackdrop("dungeon", ["castle", "glade", "inferno"])).toBeUndefined();
    expect(townBackdrop("necropolis", ["dungeon"])).toBeUndefined();
    expect(townBackdrop("dungeon", [])).toBeUndefined();
  });

  it("фон Некрополя выбирается по точной фракции, без него остаётся заглушка", () => {
    expect(
      townBackdrop("necropolis", ["castle", "dungeon", "necropolis"])?.backgroundImage,
    ).toContain("assets/ui/necropolis-town.jpg");
    expect(townBackdrop("necropolis", ["castle", "dungeon"])).toBeUndefined();
    expect(townBackdrop("stronghold", ["necropolis"])).toBeUndefined();
    expect(townBackdrop("necropolis", [])).toBeUndefined();
  });

  it("фон Цитадели выбирается по точной фракции, без него остаётся заглушка", () => {
    expect(
      townBackdrop("stronghold", ["castle", "necropolis", "stronghold"])?.backgroundImage,
    ).toContain("assets/ui/stronghold-town.jpg");
    expect(townBackdrop("stronghold", ["castle", "necropolis"])).toBeUndefined();
    expect(townBackdrop("fortress", ["stronghold"])).toBeUndefined();
    expect(townBackdrop("stronghold", [])).toBeUndefined();
  });

  it("фон Крепости выбирается по точной фракции, без него остаётся заглушка", () => {
    expect(
      townBackdrop("fortress", ["castle", "stronghold", "fortress"])?.backgroundImage,
    ).toContain("assets/ui/fortress-town.jpg");
    expect(townBackdrop("fortress", ["castle", "stronghold"])).toBeUndefined();
    expect(townBackdrop("conflux", ["fortress"])).toBeUndefined();
    expect(townBackdrop("fortress", [])).toBeUndefined();
  });

  it("фон Согласия выбирается по точной фракции, без него остаётся заглушка", () => {
    expect(townBackdrop("conflux", ["castle", "fortress", "conflux"])?.backgroundImage).toContain(
      "assets/ui/conflux-town.jpg",
    );
    expect(townBackdrop("conflux", ["castle", "fortress"])).toBeUndefined();
    expect(townBackdrop("unknown", ["conflux"])).toBeUndefined();
    expect(townBackdrop("conflux", [])).toBeUndefined();
  });

  it("город другой фракции или без файла не получает чужой фон", () => {
    expect(townBackdrop("castle", [])).toBeUndefined();
    expect(townBackdrop("glade", ["castle"])).toBeUndefined();
    expect(townBackdrop("castle", ["castle"])?.backgroundImage).toContain(
      "assets/ui/castle-town.jpg",
    );
    expect(townBackdrop("glade", ["castle", "glade"])?.backgroundImage).toContain(
      "assets/ui/glade-town.jpg",
    );
    expect(townBackdrop("glade", [])).toBeUndefined();
    expect(townBackdrop("tower", ["glade"])).toBeUndefined();
    expect(townBackdrop("../glade", ["../glade"])).toBeUndefined();
    expect(townBackdrop("new-faction", ["new-faction"])?.backgroundImage).toContain(
      "assets/ui/new-faction-town.jpg",
    );
  });
});
