import { expect, it } from "vitest";
import { assetKey } from "./mapAssets.ts";
import { sceneWith } from "./mapAssetsTestKit.ts";
import { createHeroStub } from "./stubs.ts";

const playerColors = [0xc8372d, 0x2d6fc8, 0x258443, 0x8e4cc4];

it("связывает мягкий свет героя с цветом игрока и сохраняет его без PNG", () => {
  for (const keys of [[assetKey("heroes", "ratibor")], []]) {
    const { scene, ellipses } = sceneWith(keys);
    for (const [owner] of playerColors.entries()) {
      createHeroStub(scene, `H${owner}`, owner, "ratibor");
    }
    expect(ellipses.filter(({ alpha }) => alpha === 0.045).map(({ color }) => color)).toEqual(
      playerColors,
    );
  }
});
