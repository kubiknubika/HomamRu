import { describe, expect, it } from "vitest";
import { sceneWith } from "./mapAssetsTestKit.ts";
import { createGroundShadow } from "./mapShadow.ts";
import { TILE } from "./geometry.ts";

describe("мягкая тень карты", () => {
  it("собирает три лёгких слоя в одну тень под спрайтом", () => {
    const { scene, parts } = sceneWith([]);

    createGroundShadow(scene, TILE * 0.74, TILE * 0.2);

    expect(parts.filter((part) => part === "ellipse")).toHaveLength(3);
    expect(parts.filter((part) => part === "container")).toHaveLength(1);
  });

  it("добавляет мягкий цветной отблеск только по явному материалу", () => {
    const { scene, ellipses } = sceneWith([]);

    createGroundShadow(scene, TILE * 0.74, TILE * 0.2, 0xd7b66f);

    expect(ellipses).toHaveLength(4);
    expect(ellipses.at(-1)).toEqual({ color: 0xd7b66f, alpha: 0.045 });
  });
});
