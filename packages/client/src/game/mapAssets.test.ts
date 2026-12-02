import type { ObjectState } from "@homamru/core";
import type * as Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import { assetEntries, assetKey, objectAsset, preloadMapAssets } from "./mapAssets.ts";
import { createObjectStub } from "./objectStubs.ts";
import { createHeroStub } from "./stubs.ts";

const objects = [
  { id: "a", type: "guard", x: 0, y: 0, creature: "boar", count: 1, power: 1000 },
  { id: "b", type: "guard", x: 0, y: 0, creature: "wolf", count: 1, power: 1000 },
  { id: "c", type: "pile", x: 0, y: 0, resource: "gold", amount: 100 },
  { id: "d", type: "mine", x: 0, y: 0, kind: "sawmill", owner: 0 },
] as const satisfies readonly ObjectState[];

function sceneWith(keys: string[]) {
  const parts: string[] = [];
  const make = (name: string) => {
    parts.push(name);
    const node = {
      setDisplaySize: () => node,
      setStrokeStyle: () => node,
      setAngle: () => node,
      setOrigin: () => node,
    };
    return node;
  };
  const scene = {
    textures: { exists: (key: string) => keys.includes(key) },
    add: {
      image: (_x: number, _y: number, key: string) => make(key),
      rectangle: () => make("rectangle"),
      circle: () => make("circle"),
      triangle: () => make("triangle"),
      text: (_x: number, _y: number, text: string) => make(`text:${text}`),
      container: () => make("container"),
    },
  } as unknown as Phaser.Scene;
  return { scene, parts };
}

describe("необязательные изображения карты", () => {
  it("подбирает по типу и точному идентификатору, не заменяя волка вепрем", () => {
    expect(objects.map(objectAsset)).toEqual([
      "map-art:guards:boar",
      "map-art:guards:wolf",
      "map-art:piles:gold",
      "map-art:mines:sawmill",
    ]);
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
