import type { ObjectState } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { assetKey, objectAsset } from "./mapAssets.ts";
import { sceneWith } from "./mapAssetsTestKit.ts";
import { createObjectStub } from "./objectStubs.ts";

describe("изображения городов на карте", () => {
  it("город Чащи использует своё изображение и метку владельца, иначе остаётся заглушка", () => {
    const town = {
      id: "glade-town",
      type: "town",
      x: 0,
      y: 0,
      owner: 1,
      faction: "glade",
      buildings: [],
      builtToday: false,
      available: [],
      garrison: [],
      spells: [],
    } as const satisfies ObjectState;
    expect(objectAsset(town)).toBe("map-art:towns:glade");
    const loaded = sceneWith([assetKey("towns", "glade")]);
    createObjectStub(loaded.scene, town, "");
    expect(loaded.parts).toContain("map-art:towns:glade");
    expect(loaded.parts).toContain("size:64x64");
    expect(loaded.parts).toContain("circle");
    expect(loaded.parts).toContain("text:2");
    const absent = sceneWith([assetKey("towns", "castle")]);
    createObjectStub(absent.scene, town, "");
    expect(absent.parts).toContain("rectangle");
    expect(absent.parts).toContain("text:Г");
    expect(absent.parts).not.toContain("map-art:towns:castle");
    const otherFaction = sceneWith([assetKey("towns", "glade")]);
    createObjectStub(otherFaction.scene, { ...town, faction: "tower" }, "");
    expect(otherFaction.parts).toContain("text:Г");
    expect(otherFaction.parts).not.toContain("map-art:towns:glade");
  });
  it("город Башни использует свою текстуру и метку владельца, а не рисунок Чащи", () => {
    const town = {
      id: "tower-town",
      type: "town",
      x: 0,
      y: 0,
      owner: 1,
      faction: "tower",
      buildings: [],
      builtToday: false,
      available: [],
      garrison: [],
      spells: [],
    } as const satisfies ObjectState;
    expect(objectAsset(town)).toBe("map-art:towns:tower");
    const loaded = sceneWith([assetKey("towns", "tower"), assetKey("towns", "glade")]);
    createObjectStub(loaded.scene, town, "");
    expect(loaded.parts).toContain("map-art:towns:tower");
    expect(loaded.parts).toContain("size:64x64");
    expect(loaded.parts).toContain("circle");
    expect(loaded.parts).toContain("text:2");
    expect(loaded.parts).not.toContain("map-art:towns:glade");
    const absent = sceneWith([assetKey("towns", "glade")]);
    createObjectStub(absent.scene, town, "");
    expect(absent.parts).toContain("rectangle");
    expect(absent.parts).toContain("text:Г");
    expect(absent.parts).not.toContain("map-art:towns:glade");
    const otherFaction = sceneWith([assetKey("towns", "tower")]);
    createObjectStub(otherFaction.scene, { ...town, faction: "inferno" }, "");
    expect(otherFaction.parts).toContain("text:Г");
    expect(otherFaction.parts).not.toContain("map-art:towns:tower");
  });
  it("город Инферно использует свою текстуру и метку владельца, а не рисунок Башни", () => {
    const town = {
      id: "inferno-town",
      type: "town",
      x: 0,
      y: 0,
      owner: 1,
      faction: "inferno",
      buildings: [],
      builtToday: false,
      available: [],
      garrison: [],
      spells: [],
    } as const satisfies ObjectState;
    expect(objectAsset(town)).toBe("map-art:towns:inferno");
    const loaded = sceneWith([assetKey("towns", "inferno"), assetKey("towns", "tower")]);
    createObjectStub(loaded.scene, town, "");
    expect(loaded.parts).toContain("map-art:towns:inferno");
    expect(loaded.parts).toContain("size:64x64");
    expect(loaded.parts).toContain("circle");
    expect(loaded.parts).toContain("text:2");
    expect(loaded.parts).not.toContain("map-art:towns:tower");
    const absent = sceneWith([assetKey("towns", "tower")]);
    createObjectStub(absent.scene, town, "");
    expect(absent.parts).toContain("rectangle");
    expect(absent.parts).toContain("text:Г");
    expect(absent.parts).not.toContain("map-art:towns:tower");
    const otherFaction = sceneWith([assetKey("towns", "inferno")]);
    createObjectStub(otherFaction.scene, { ...town, faction: "dungeon" }, "");
    expect(otherFaction.parts).toContain("text:Г");
    expect(otherFaction.parts).not.toContain("map-art:towns:inferno");
  });
  it("город Подземелья использует свою текстуру и метку владельца, а не рисунок Инферно", () => {
    const town = {
      id: "dungeon-town",
      type: "town",
      x: 0,
      y: 0,
      owner: 1,
      faction: "dungeon",
      buildings: [],
      builtToday: false,
      available: [],
      garrison: [],
      spells: [],
    } as const satisfies ObjectState;
    expect(objectAsset(town)).toBe("map-art:towns:dungeon");
    const loaded = sceneWith([assetKey("towns", "dungeon"), assetKey("towns", "inferno")]);
    createObjectStub(loaded.scene, town, "");
    expect(loaded.parts).toContain("map-art:towns:dungeon");
    expect(loaded.parts).toContain("size:64x64");
    expect(loaded.parts).toContain("circle");
    expect(loaded.parts).toContain("text:2");
    expect(loaded.parts).not.toContain("map-art:towns:inferno");
    const absent = sceneWith([assetKey("towns", "inferno")]);
    createObjectStub(absent.scene, town, "");
    expect(absent.parts).toContain("rectangle");
    expect(absent.parts).toContain("text:Г");
    expect(absent.parts).not.toContain("map-art:towns:inferno");
    const otherFaction = sceneWith([assetKey("towns", "dungeon")]);
    createObjectStub(otherFaction.scene, { ...town, faction: "necropolis" }, "");
    expect(otherFaction.parts).toContain("text:Г");
    expect(otherFaction.parts).not.toContain("map-art:towns:dungeon");
  });
  it("город Некрополя использует свою текстуру и метку владельца, а не рисунок Подземелья", () => {
    const town = {
      id: "necropolis-town",
      type: "town",
      x: 0,
      y: 0,
      owner: 1,
      faction: "necropolis",
      buildings: [],
      builtToday: false,
      available: [],
      garrison: [],
      spells: [],
    } as const satisfies ObjectState;
    expect(objectAsset(town)).toBe("map-art:towns:necropolis");
    const loaded = sceneWith([assetKey("towns", "necropolis"), assetKey("towns", "dungeon")]);
    createObjectStub(loaded.scene, town, "");
    expect(loaded.parts).toContain("map-art:towns:necropolis");
    expect(loaded.parts).toContain("size:64x64");
    expect(loaded.parts).toContain("circle");
    expect(loaded.parts).toContain("text:2");
    expect(loaded.parts).not.toContain("map-art:towns:dungeon");
    const absent = sceneWith([assetKey("towns", "dungeon")]);
    createObjectStub(absent.scene, town, "");
    expect(absent.parts).toContain("rectangle");
    expect(absent.parts).toContain("text:Г");
    expect(absent.parts).not.toContain("map-art:towns:dungeon");
    const otherFaction = sceneWith([assetKey("towns", "necropolis")]);
    createObjectStub(otherFaction.scene, { ...town, faction: "stronghold" }, "");
    expect(otherFaction.parts).toContain("text:Г");
    expect(otherFaction.parts).not.toContain("map-art:towns:necropolis");
  });
  it("город Цитадели использует свою текстуру и метку владельца, а не рисунок Некрополя", () => {
    const town = {
      id: "stronghold-town",
      type: "town",
      x: 0,
      y: 0,
      owner: 1,
      faction: "stronghold",
      buildings: [],
      builtToday: false,
      available: [],
      garrison: [],
      spells: [],
    } as const satisfies ObjectState;
    expect(objectAsset(town)).toBe("map-art:towns:stronghold");
    const loaded = sceneWith([assetKey("towns", "stronghold"), assetKey("towns", "necropolis")]);
    createObjectStub(loaded.scene, town, "");
    expect(loaded.parts).toContain("map-art:towns:stronghold");
    expect(loaded.parts).toContain("size:64x64");
    expect(loaded.parts).toContain("circle");
    expect(loaded.parts).toContain("text:2");
    expect(loaded.parts).not.toContain("map-art:towns:necropolis");
    const absent = sceneWith([assetKey("towns", "necropolis")]);
    createObjectStub(absent.scene, town, "");
    expect(absent.parts).toContain("rectangle");
    expect(absent.parts).toContain("text:Г");
    expect(absent.parts).not.toContain("map-art:towns:necropolis");
    const otherFaction = sceneWith([assetKey("towns", "stronghold")]);
    createObjectStub(otherFaction.scene, { ...town, faction: "fortress" }, "");
    expect(otherFaction.parts).toContain("text:Г");
    expect(otherFaction.parts).not.toContain("map-art:towns:stronghold");
  });
  it("город Крепости использует свою текстуру и метку владельца, а не рисунок Цитадели", () => {
    const town = {
      id: "fortress-town",
      type: "town",
      x: 0,
      y: 0,
      owner: 1,
      faction: "fortress",
      buildings: [],
      builtToday: false,
      available: [],
      garrison: [],
      spells: [],
    } as const satisfies ObjectState;
    expect(objectAsset(town)).toBe("map-art:towns:fortress");
    const loaded = sceneWith([assetKey("towns", "fortress"), assetKey("towns", "stronghold")]);
    createObjectStub(loaded.scene, town, "");
    expect(loaded.parts).toContain("map-art:towns:fortress");
    expect(loaded.parts).toContain("size:64x64");
    expect(loaded.parts).toContain("circle");
    expect(loaded.parts).toContain("text:2");
    expect(loaded.parts).not.toContain("map-art:towns:stronghold");
    const absent = sceneWith([assetKey("towns", "stronghold")]);
    createObjectStub(absent.scene, town, "");
    expect(absent.parts).toContain("rectangle");
    expect(absent.parts).toContain("text:Г");
    expect(absent.parts).not.toContain("map-art:towns:stronghold");
    const otherFaction = sceneWith([assetKey("towns", "fortress")]);
    createObjectStub(otherFaction.scene, { ...town, faction: "conflux" }, "");
    expect(otherFaction.parts).toContain("text:Г");
    expect(otherFaction.parts).not.toContain("map-art:towns:fortress");
  });
  it("город Согласия использует свою текстуру и метку владельца, а не рисунок Крепости", () => {
    const town = {
      id: "conflux-town",
      type: "town",
      x: 0,
      y: 0,
      owner: 1,
      faction: "conflux",
      buildings: [],
      builtToday: false,
      available: [],
      garrison: [],
      spells: [],
    } as const satisfies ObjectState;
    expect(objectAsset(town)).toBe("map-art:towns:conflux");
    const loaded = sceneWith([assetKey("towns", "conflux"), assetKey("towns", "fortress")]);
    createObjectStub(loaded.scene, town, "");
    expect(loaded.parts).toContain("map-art:towns:conflux");
    expect(loaded.parts).toContain("size:64x64");
    expect(loaded.parts).toContain("circle");
    expect(loaded.parts).toContain("text:2");
    expect(loaded.parts).not.toContain("map-art:towns:fortress");
    const absent = sceneWith([assetKey("towns", "fortress")]);
    createObjectStub(absent.scene, town, "");
    expect(absent.parts).toContain("rectangle");
    expect(absent.parts).toContain("text:Г");
    expect(absent.parts).not.toContain("map-art:towns:fortress");
    const otherFaction = sceneWith([assetKey("towns", "conflux")]);
    createObjectStub(otherFaction.scene, { ...town, faction: "unknown" }, "");
    expect(otherFaction.parts).toContain("text:Г");
    expect(otherFaction.parts).not.toContain("map-art:towns:conflux");
  });
});
