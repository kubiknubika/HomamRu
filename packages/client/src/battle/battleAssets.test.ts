import type { StackState } from "@homamru/core";
import type * as Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import {
  battleAssetEntries,
  battleAssetKey,
  battleUnitImage,
  preloadBattleAssets,
} from "./battleAssets.ts";
import { createStackStub } from "./battleStubs.ts";
import { startTrialBattle } from "./trialBattle.ts";

function fakeScene(keys: string[]) {
  const parts: string[] = [];
  const node = {
    setStrokeStyle: () => node,
    setOrigin: () => node,
    setDisplaySize: (width: number, height: number) => {
      parts.push(`size:${width}x${height}`);
      return node;
    },
    setFlipX: (flip: boolean) => {
      parts.push(`flip:${String(flip)}`);
      return node;
    },
    setVisible: () => node,
    destroy: () => {
      parts.push("destroy");
    },
  };
  const scene = {
    textures: { exists: (key: string) => keys.includes(key) },
    add: {
      circle: () => {
        parts.push("circle");
        return node;
      },
      triangle: () => {
        parts.push("triangle");
        return node;
      },
      text: (_x: number, _y: number, text: string) => {
        parts.push(`text:${text}`);
        return node;
      },
      image: (_x: number, _y: number, key: string) => {
        parts.push(key);
        return node;
      },
      container: () => node,
    },
  } as unknown as Phaser.Scene;
  return { scene, parts };
}
const stack = {
  side: 1,
  count: 12,
  creature: { id: "slinger", name: "Пращник", shots: 10 },
} as StackState;

describe("необязательные изображения боя", () => {
  it("разрешает только точные имена и относительные пути", () => {
    expect(
      battleAssetEntries([
        "units/slinger.png",
        "field/grass.png",
        "units/../boar.png",
        "units/Falcon.png",
        "other/boar.png",
      ]),
    ).toEqual([
      { key: "battle-art:units:slinger", url: "./assets/battle/units/slinger.png" },
      { key: "battle-art:field:grass", url: "./assets/battle/field/grass.png" },
    ]);
    expect(battleAssetEntries([])).toEqual([]);
  });
  it("портрет очереди использует только имеющийся файл конкретного существа", () => {
    expect(battleUnitImage("slinger", ["units/slinger.png"])).toMatch(
      /assets\/battle\/units\/slinger\.png$/,
    );
    expect(battleUnitImage("militia", ["units/slinger.png"])).toBeUndefined();
    expect(battleUnitImage("../slinger", ["units/../slinger.png"])).toBeUndefined();
  });
  it("не запрашивает отсутствующие и загруженные файлы", () => {
    const image = vi.fn<(key: string, url: string) => void>();
    const scene = {
      textures: { exists: (key: string) => key === battleAssetKey("field", "grass") },
      load: { image },
    } as unknown as Phaser.Scene;
    preloadBattleAssets(scene, []);
    expect(image).not.toHaveBeenCalled();
    preloadBattleAssets(scene, ["field/grass.png", "units/boar.png"]);
    expect(image).toHaveBeenCalledExactlyOnceWith(
      "battle-art:units:boar",
      "./assets/battle/units/boar.png",
    );
  });
  it("использует точную картинку, разворачивает обороняющихся и сохраняет метки", () => {
    const { scene, parts } = fakeScene([battleAssetKey("units", "slinger")]);
    const stub = createStackStub(scene, stack, 40);
    expect(parts).toContain("battle-art:units:slinger");
    expect(parts).toContain(`size:${40 * 1.15}x${40 * 1.15}`);
    expect(parts).toContain("flip:true");
    expect(parts).toContain("text:2: 12");
    expect(parts).toContain("triangle");
    expect(stub.side).toBe(1);
  });
  it("катапульта использует свой точный ID, а без PNG сохраняет букву и метки", () => {
    const catapult = startTrialBattle(1, "siege").state.stacks.find(
      (candidate) => candidate.creature.id === "catapult",
    );
    if (catapult === undefined) throw new Error("катапульта отсутствует");
    const key = battleAssetKey("units", "catapult");
    const illustrated = fakeScene([key]);
    createStackStub(illustrated.scene, catapult, 40);
    expect(illustrated.parts).toContain(key);
    expect(illustrated.parts).toContain("flip:false");
    expect(illustrated.parts).toContain("text:1: 1");
    expect(illustrated.parts).toContain("triangle");
    expect(illustrated.parts).toContain("destroy");
    const fallback = fakeScene([]);
    createStackStub(fallback.scene, catapult, 40);
    expect(fallback.parts).toContain("text:К");
    expect(fallback.parts).toContain("text:1: 1");
    expect(fallback.parts).toContain("triangle");
    expect(fallback.parts).not.toContain(key);
    expect(fallback.parts).not.toContain("destroy");
  });
  it("улучшения Чащи не подменяются базовыми изображениями в частичном наборе", () => {
    const pairs = [
      ["kentaur", "kentaur-elder"],
      ["huntress", "huntress-ranger"],
      ["eagle", "eagle-storm"],
      ["ent", "ent-ancient"],
      ["warden", "warden-stone"],
    ] as const;
    for (const [base, upgraded] of pairs) {
      const { scene, parts } = fakeScene([battleAssetKey("units", base)]);
      const creature = { id: upgraded, name: "Улучшение", shots: base === "huntress" ? 14 : 0 };
      createStackStub(scene, { ...stack, creature } as StackState, 40);
      expect(parts).toContain("text:У");
      expect(parts).not.toContain(battleAssetKey("units", base));
      expect(parts).not.toContain(battleAssetKey("units", upgraded));
      expect(parts.includes("triangle")).toBe(base === "huntress");
    }
  });
  it("при отсутствии или повреждении текстуры показывает исходную заглушку", () => {
    const { scene, parts } = fakeScene([battleAssetKey("units", "boar")]);
    createStackStub(scene, stack, 40);
    expect(parts).toContain("text:П");
    expect(parts).toContain("text:2: 12");
    expect(parts).toContain("triangle");
    expect(parts).not.toContain("battle-art:units:boar");
  });
});
