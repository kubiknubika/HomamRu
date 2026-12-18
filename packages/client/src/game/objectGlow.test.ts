import type { ObjectState } from "@homamru/core";
import { expect, it } from "vitest";
import { assetKey, objectAsset } from "./mapAssets.ts";
import { sceneWith } from "./mapAssetsTestKit.ts";
import { createObjectStub } from "./objectStubs.ts";

const objects = [
  { id: "guard", type: "guard", x: 0, y: 0, creature: "boar", count: 1, power: 1000 },
  { id: "pile", type: "pile", x: 0, y: 0, resource: "gold", amount: 100 },
  { id: "mine", type: "mine", x: 0, y: 0, kind: "sawmill", owner: null },
  {
    id: "town",
    type: "town",
    x: 0,
    y: 0,
    owner: 0,
    faction: "castle",
    buildings: [],
    builtToday: false,
    available: [],
    garrison: [],
    spells: [],
  },
] as const satisfies readonly ObjectState[];

it("отражает материал объекта под PNG и под кодовой заглушкой", () => {
  const expected = [0x8a6fa8, 0xe9c53a, 0x8b5a2b, 0xc8372d];
  for (const keys of [objects.map(objectAsset), []]) {
    const { scene, ellipses } = sceneWith(keys);
    for (const object of objects) createObjectStub(scene, object, "Вепрь");
    expect(ellipses.filter(({ alpha }) => alpha === 0.045).map(({ color }) => color)).toEqual(
      expected,
    );
  }
});

it("не подменяет материал охранника при загруженном PNG", () => {
  const guard = objects[0];
  const { scene, ellipses } = sceneWith([assetKey("guards", guard.creature)]);
  createObjectStub(scene, guard, "Вепрь");
  expect(ellipses.filter(({ alpha }) => alpha === 0.045).map(({ color }) => color)).toEqual([
    0x8a6fa8,
  ]);
});
