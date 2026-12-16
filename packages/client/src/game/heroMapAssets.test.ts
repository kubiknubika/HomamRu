import { describe, expect, it } from "vitest";
import { assetKey } from "./mapAssets.ts";
import { sceneWith } from "./mapAssetsTestKit.ts";
import { createHeroStub } from "./stubs.ts";

describe("изображение Велены на карте", () => {
  it("использует точный вид и отдельную метку героя и владельца", () => {
    const scene = sceneWith([assetKey("heroes", "velena"), assetKey("heroes", "ratibor")]);
    createHeroStub(scene.scene, "B", 1, "velena");
    expect(scene.parts).toContain("map-art:heroes:velena");
    expect(scene.parts).toContain("size:64x64");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:B");
    expect(scene.parts).not.toContain("map-art:heroes:ratibor");
  });
  it("при отсутствии изображения не подменяет героя Ратибором", () => {
    const scene = sceneWith([assetKey("heroes", "ratibor")]);
    createHeroStub(scene.scene, "B", 1, "velena");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:B");
    expect(scene.parts).not.toContain("map-art:heroes:ratibor");
    expect(scene.parts).not.toContain("map-art:heroes:velena");
  });
  it("не подставляет Велену другим видам героев", () => {
    const scene = sceneWith([assetKey("heroes", "velena")]);
    createHeroStub(scene.scene, "C", 0, "milava");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:C");
    expect(scene.parts).not.toContain("map-art:heroes:velena");
  });
});

describe("изображение Горислава на карте", () => {
  it("выбирает точный вид, сохраняя отдельную метку", () => {
    const scene = sceneWith([assetKey("heroes", "gorislav"), assetKey("heroes", "velena")]);
    createHeroStub(scene.scene, "C", 1, "gorislav");
    expect(scene.parts).toContain("map-art:heroes:gorislav");
    expect(scene.parts).toContain("size:64x64");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:C");
    expect(scene.parts).not.toContain("map-art:heroes:velena");
  });
  it("не подменяет отсутствующий рисунок другим героем", () => {
    const scene = sceneWith([assetKey("heroes", "velena")]);
    createHeroStub(scene.scene, "C", 1, "gorislav");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:C");
    expect(scene.parts).not.toContain("map-art:heroes:velena");
    expect(scene.parts).not.toContain("map-art:heroes:gorislav");
  });
  it("не подставляет Горислава непохожим героям", () => {
    const scene = sceneWith([assetKey("heroes", "gorislav")]);
    createHeroStub(scene.scene, "D", 0, "milava");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:D");
    expect(scene.parts).not.toContain("map-art:heroes:gorislav");
  });
});

describe("изображение Милавы на карте", () => {
  it("выбирает точный вид, сохраняя отдельную метку", () => {
    const scene = sceneWith([assetKey("heroes", "milava"), assetKey("heroes", "velena")]);
    createHeroStub(scene.scene, "D", 1, "milava");
    expect(scene.parts).toContain("map-art:heroes:milava");
    expect(scene.parts).toContain("size:64x64");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:D");
    expect(scene.parts).not.toContain("map-art:heroes:velena");
  });
  it("не подменяет отсутствующий рисунок другим героем", () => {
    const scene = sceneWith([assetKey("heroes", "gorislav")]);
    createHeroStub(scene.scene, "D", 1, "milava");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:D");
    expect(scene.parts).not.toContain("map-art:heroes:gorislav");
    expect(scene.parts).not.toContain("map-art:heroes:milava");
  });
  it("не подставляет Милаву другим героям", () => {
    const scene = sceneWith([assetKey("heroes", "milava")]);
    createHeroStub(scene.scene, "E", 0, "svetozar");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:E");
    expect(scene.parts).not.toContain("map-art:heroes:milava");
  });
});

describe("изображение Светозара на карте", () => {
  it("выбирает точный вид, сохраняя отдельную метку", () => {
    const scene = sceneWith([assetKey("heroes", "svetozar"), assetKey("heroes", "ratibor")]);
    createHeroStub(scene.scene, "E", 1, "svetozar");
    expect(scene.parts).toContain("map-art:heroes:svetozar");
    expect(scene.parts).toContain("size:64x64");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:E");
    expect(scene.parts).not.toContain("map-art:heroes:ratibor");
  });
  it("не подменяет отсутствующий рисунок другим героем", () => {
    const scene = sceneWith([assetKey("heroes", "milava")]);
    createHeroStub(scene.scene, "E", 1, "svetozar");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:E");
    expect(scene.parts).not.toContain("map-art:heroes:milava");
    expect(scene.parts).not.toContain("map-art:heroes:svetozar");
  });
  it("не подставляет Светозара другим героям", () => {
    const scene = sceneWith([assetKey("heroes", "svetozar")]);
    createHeroStub(scene.scene, "F", 0, "zhdana");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:F");
    expect(scene.parts).not.toContain("map-art:heroes:svetozar");
  });
});

describe("изображение Жданы на карте", () => {
  it("выбирает точный вид, сохраняя отдельную метку", () => {
    const scene = sceneWith([assetKey("heroes", "zhdana"), assetKey("heroes", "milava")]);
    createHeroStub(scene.scene, "F", 1, "zhdana");
    expect(scene.parts).toContain("map-art:heroes:zhdana");
    expect(scene.parts).toContain("size:64x64");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:F");
    expect(scene.parts).not.toContain("map-art:heroes:milava");
  });
  it("не подменяет отсутствующий рисунок другим героем", () => {
    const scene = sceneWith([assetKey("heroes", "svetozar")]);
    createHeroStub(scene.scene, "F", 1, "zhdana");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:F");
    expect(scene.parts).not.toContain("map-art:heroes:svetozar");
    expect(scene.parts).not.toContain("map-art:heroes:zhdana");
  });
  it("не подставляет Ждану неизвестному виду героя", () => {
    const scene = sceneWith([assetKey("heroes", "zhdana")]);
    createHeroStub(scene.scene, "G", 0, "unknown");
    expect(scene.parts).toContain("circle");
    expect(scene.parts).toContain("text:G");
    expect(scene.parts).not.toContain("map-art:heroes:zhdana");
  });
});
