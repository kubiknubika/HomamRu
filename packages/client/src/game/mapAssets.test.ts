import type { ObjectState } from "@homamru/core";
import type * as Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import { assetEntries, assetKey, objectAsset, preloadMapAssets } from "./mapAssets.ts";
import { createObjectStub, mapObjectDisplaySize } from "./objectStubs.ts";
import { sceneWith } from "./mapAssetsTestKit.ts";
import { createHeroStub } from "./stubs.ts";

const objects = [
  { id: "a", type: "guard", x: 0, y: 0, creature: "boar", count: 1, power: 1000 },
  { id: "b", type: "guard", x: 0, y: 0, creature: "wolf", count: 1, power: 1000 },
  { id: "c", type: "pile", x: 0, y: 0, resource: "gold", amount: 100 },
  { id: "d", type: "mine", x: 0, y: 0, kind: "sawmill", owner: 0 },
] as const satisfies readonly ObjectState[];

describe("необязательные изображения карты", () => {
  it("подбирает по типу и точному идентификатору, не заменяя волка вепрем", () => {
    expect(objects.map(objectAsset)).toEqual([
      "map-art:guards:boar",
      "map-art:guards:wolf",
      "map-art:piles:gold",
      "map-art:mines:sawmill",
    ]);
    expect(mapObjectDisplaySize("pile")).toBe(56);
    expect(mapObjectDisplaySize("guard")).toBe(64);
    expect(mapObjectDisplaySize("mine")).toBe(68);
    expect(mapObjectDisplaySize("town")).toBe(72);
  });
  it("обнаруживает только допустимые файлы и формирует относительные URL", () => {
    expect(
      assetEntries([
        "terrain/land.png",
        "mines/ore-pit.png",
        "guards/../boar.png",
        "heroes/Bad.png",
        "foo/a.png",
      ]),
    ).toEqual([
      { key: "map-art:terrain:land", url: "./assets/terrain/land.png" },
      { key: "map-art:mines:ore-pit", url: "./assets/mines/ore-pit.png" },
    ]);
    expect(assetEntries([])).toEqual([]);
  });
  it("регистрирует только допустимые файлы наборов ресурсов", () => {
    expect(
      assetEntries([
        "resources/fivem/mercury.png",
        "resources/saint11/gold.png",
        "resources/unknown/gold.png",
        "resources/horizons/../gold.png",
      ]),
    ).toEqual([
      { key: "resource-art:fivem:mercury", url: "./assets/resources/fivem/mercury.png" },
      { key: "resource-art:saint11:gold", url: "./assets/resources/saint11/gold.png" },
    ]);
  });
  it("кучка использует выбранный набор и возвращается к прежней картинке или заглушке", () => {
    const pile = objects[2];
    const selected = sceneWith(["resource-art:fivem:gold", objectAsset(pile)]);
    createObjectStub(selected.scene, pile, "", "fivem");
    expect(selected.parts).toContain("resource-art:fivem:gold");
    const partial = sceneWith([objectAsset(pile)]);
    createObjectStub(partial.scene, pile, "", "horizons");
    expect(partial.parts).toContain(objectAsset(pile));
    const empty = sceneWith([]);
    createObjectStub(empty.scene, pile, "", "saint11");
    expect(empty.parts).toContain("rectangle");
  });
  it("новые охранники выбирают свои изображения, а без них остаются буквами", () => {
    const ids = ["militia", "slinger", "armsman", "falcon"] as const;
    const guards = ids.map((creature) => ({
      id: creature,
      type: "guard" as const,
      x: 0,
      y: 0,
      creature,
      count: 1,
      power: 1000,
    }));
    const keys = ids.map((id) => assetKey("guards", id));
    expect(guards.map(objectAsset)).toEqual(keys);
    const loaded = sceneWith(keys);
    const missing = sceneWith([]);
    for (const guard of guards) {
      createObjectStub(loaded.scene, guard, "Охранник");
      createObjectStub(missing.scene, guard, "Охранник");
    }
    for (const key of keys) expect(loaded.parts).toContain(key);
    expect(loaded.parts.filter((part) => part === "size:64x64")).toHaveLength(4);
    expect(missing.parts.filter((part) => part === "text:О")).toHaveLength(4);
  });
  it("нейтральные охранники выбираются точно по ID и не подменяют друг друга", () => {
    const ids = [
      "peasant",
      "rogue",
      "troll",
      "enchanter",
      "golem-gold",
      "golem-diamond",
      "dragon-azure",
      "dragon-crystal",
      "dragon-fairie",
      "dragon-rust",
    ];
    const guards = ids.map((creature) => ({
      id: creature,
      type: "guard" as const,
      x: 0,
      y: 0,
      creature,
      count: 1,
      power: 1000,
    }));
    const keys = ids.map((id) => assetKey("guards", id));
    expect(guards.map(objectAsset)).toEqual(keys);
    const loaded = sceneWith(keys);
    const missing = sceneWith([]);
    for (const guard of guards) {
      createObjectStub(loaded.scene, guard, "Охранник");
      createObjectStub(missing.scene, guard, "Охранник");
    }
    for (const key of keys) expect(loaded.parts).toContain(key);
    expect(loaded.parts.filter((part) => part === "size:64x64")).toHaveLength(ids.length);
    expect(missing.parts.filter((part) => part === "text:О")).toHaveLength(ids.length);
  });
  it("охранники замка и их улучшения выбираются по точному ID", () => {
    const ids = [
      "militia-vet",
      "slinger-ace",
      "falcon-gold",
      "armsman-guard",
      "cavalier",
      "cavalier-lance",
      "champion",
      "champion-paladin",
      "griffin",
      "griffin-silver",
    ];
    const guards = ids.map((creature) => ({
      id: creature,
      type: "guard" as const,
      x: 0,
      y: 0,
      creature,
      count: 1,
      power: 1000,
    }));
    const keys = ids.map((id) => assetKey("guards", id));
    expect(guards.map(objectAsset)).toEqual(keys);
    const loaded = sceneWith(keys);
    const missing = sceneWith([]);
    for (const guard of guards) {
      createObjectStub(loaded.scene, guard, "Охранник");
      createObjectStub(missing.scene, guard, "Охранник");
    }
    for (const key of keys) expect(loaded.parts).toContain(key);
    expect(loaded.parts.filter((part) => part === "size:64x64")).toHaveLength(ids.length);
    expect(missing.parts.filter((part) => part === "text:О")).toHaveLength(ids.length);
  });
  it("охранники Чащи и их улучшения выбираются по точному ID", () => {
    const ids = [
      "kentaur",
      "kentaur-elder",
      "huntress",
      "huntress-ranger",
      "eagle",
      "eagle-storm",
      "ent",
      "ent-ancient",
      "warden",
      "warden-stone",
      "wyvern",
      "wyvern-royal",
      "aurochs",
      "aurochs-king",
    ];
    const guards = ids.map((creature) => ({
      id: creature,
      type: "guard" as const,
      x: 0,
      y: 0,
      creature,
      count: 1,
      power: 1000,
    }));
    const keys = ids.map((id) => assetKey("guards", id));
    expect(guards.map(objectAsset)).toEqual(keys);
    const loaded = sceneWith(keys);
    const missing = sceneWith([]);
    for (const guard of guards) {
      createObjectStub(loaded.scene, guard, "Охранник");
      createObjectStub(missing.scene, guard, "Охранник");
    }
    for (const key of keys) expect(loaded.parts).toContain(key);
    expect(loaded.parts.filter((part) => part === "size:64x64")).toHaveLength(ids.length);
    expect(missing.parts.filter((part) => part === "text:О")).toHaveLength(ids.length);
    const partial = sceneWith([assetKey("guards", "ent")]);
    const ancient = guards.find((guard) => guard.creature === "ent-ancient");
    if (ancient === undefined) throw new Error("Нет древнего древня");
    createObjectStub(partial.scene, ancient, "Древний древень");
    expect(partial.parts).toContain("text:Д");
    expect(partial.parts).not.toContain(assetKey("guards", "ent"));
  });
  it("отсутствующее улучшение не подменяется базовым существом", () => {
    const scene = sceneWith([assetKey("guards", "griffin")]);
    const improved = {
      id: "g",
      type: "guard",
      x: 0,
      y: 0,
      creature: "griffin-silver",
      count: 1,
      power: 1000,
    } as const satisfies ObjectState;
    createObjectStub(scene.scene, improved, "Серебряная грива");
    expect(scene.parts).toContain("text:С");
    expect(scene.parts).not.toContain("map-art:guards:griffin");
  });
  it("не запрашивает отсутствующие или уже загруженные файлы", () => {
    const load = vi.fn<(key: string, url: string) => void>();
    const scene = {
      textures: { exists: (key: string) => key === assetKey("terrain", "land") },
      load: { image: load },
    } as unknown as Phaser.Scene;
    preloadMapAssets(scene, []);
    expect(load).not.toHaveBeenCalled();
    preloadMapAssets(scene, ["terrain/land.png", "guards/boar.png"]);
    expect(load).toHaveBeenCalledExactlyOnceWith("map-art:guards:boar", "./assets/guards/boar.png");
  });
  it("использует изображения и независимые метки владельца, когда текстура загружена", () => {
    const { scene, parts } = sceneWith(objects.map(objectAsset));
    for (const object of objects) createObjectStub(scene, object, "Вепрь");
    expect(parts).toContain("map-art:guards:boar");
    expect(parts).toContain("size:56x56");
    expect(parts).toContain("size:64x64");
    expect(parts).toContain("size:68x68");
    expect(parts).toContain("map-art:mines:sawmill");
    expect(parts).toContain("text:1");
    expect(parts).not.toContain("triangle");
  });
  it("неполный набор и испорченный PNG без текстуры дают прежние заглушки", () => {
    const { scene, parts } = sceneWith([assetKey("guards", "boar")]);
    createObjectStub(scene, objects[0], "Вепрь");
    createObjectStub(scene, objects[1], "Волк");
    createObjectStub(scene, objects[3], "");
    expect(parts).toContain("map-art:guards:boar");
    expect(parts).toContain("text:В");
    expect(parts).toContain("triangle");
  });
  it("герой не подменяет другой вид и сохраняет идентификатор и цвет владельца", () => {
    const { scene, parts } = sceneWith([assetKey("heroes", "ratibor")]);
    createHeroStub(scene, "A", 1, "ratibor");
    createHeroStub(scene, "B", 0, "milava");
    expect(parts).toContain("map-art:heroes:ratibor");
    expect(parts).toContain("text:A");
    expect(parts).toContain("text:B");
    expect(parts).not.toContain("map-art:heroes:milava");
  });
});

describe("изображения редких ресурсов", () => {
  const rareObjects = [
    { id: "a", type: "mine", x: 0, y: 0, kind: "alchemist-lab", owner: null },
    { id: "b", type: "mine", x: 0, y: 0, kind: "sulfur-dune", owner: null },
    { id: "c", type: "mine", x: 0, y: 0, kind: "crystal-cavern", owner: null },
    { id: "d", type: "mine", x: 0, y: 0, kind: "gem-pond", owner: null },
    { id: "e", type: "pile", x: 0, y: 0, resource: "mercury", amount: 4 },
    { id: "f", type: "pile", x: 0, y: 0, resource: "sulfur", amount: 4 },
    { id: "g", type: "pile", x: 0, y: 0, resource: "crystal", amount: 4 },
    { id: "h", type: "pile", x: 0, y: 0, resource: "gems", amount: 4 },
  ] as const satisfies readonly ObjectState[];

  it("разные шахты и кучки выбирают ровно своё изображение", () => {
    const expected = [
      "map-art:mines:alchemist-lab",
      "map-art:mines:sulfur-dune",
      "map-art:mines:crystal-cavern",
      "map-art:mines:gem-pond",
      "map-art:piles:mercury",
      "map-art:piles:sulfur",
      "map-art:piles:crystal",
      "map-art:piles:gems",
    ];
    expect(rareObjects.map(objectAsset)).toEqual(expected);
    const { scene, parts } = sceneWith(expected);
    for (const object of rareObjects) createObjectStub(scene, object, "");
    for (const key of expected) expect(parts).toContain(key);
  });

  it("каждый редкий объект имеет заглушку при отсутствии своей текстуры", () => {
    const { scene, parts } = sceneWith([]);
    for (const object of rareObjects) createObjectStub(scene, object, "");
    expect(parts.filter((part) => part === "rectangle")).toHaveLength(8);
    expect(parts.filter((part) => part.startsWith("map-art:"))).toHaveLength(0);
  });

  it("захват редкой шахты отдельно показывает номер владельца", () => {
    const owned = { ...rareObjects[0], owner: 1 };
    const { scene, parts } = sceneWith([objectAsset(owned)]);
    createObjectStub(scene, owned, "");
    expect(parts).toContain("map-art:mines:alchemist-lab");
    expect(parts).toContain("circle");
    expect(parts).toContain("text:2");
  });
});
