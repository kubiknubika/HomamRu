import type { BattleState } from "@homamru/core";
import type * as Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import { battleAssetKey } from "./battleAssets.ts";
import { drawBattleField, fieldArtKey } from "./battleFieldView.ts";
import { cellCenter, layoutOf } from "./battleGeometry.ts";
import { createBattleSession } from "./battleSession.ts";
import { startTrialBattle } from "./trialBattle.ts";

const layout = layoutOf({ x: 0, y: 0, width: 900, height: 450 });
const cell = { col: 7, row: 5 };
const key = (id: string) => battleAssetKey("field", id);

function renderer(available: string[]) {
  const image = { setDisplaySize: vi.fn<(...args: unknown[]) => object>().mockReturnThis() };
  const scene = {
    textures: { exists: (name: string) => available.includes(name) },
    add: { image: vi.fn<(...args: unknown[]) => typeof image>(() => image) },
  };
  const graphics = {
    scene,
    clear: vi.fn<(...args: unknown[]) => void>(),
    lineStyle: vi.fn<(...args: unknown[]) => void>(),
    fillStyle: vi.fn<(...args: unknown[]) => void>(),
    fillPath: vi.fn<(...args: unknown[]) => void>(),
    strokePath: vi.fn<(...args: unknown[]) => void>(),
    beginPath: vi.fn<(...args: unknown[]) => void>(),
    moveTo: vi.fn<(...args: unknown[]) => void>(),
    lineTo: vi.fn<(...args: unknown[]) => void>(),
    closePath: vi.fn<(...args: unknown[]) => void>(),
  };
  const layer = {
    add: vi.fn<(...args: unknown[]) => void>(),
    removeAll: vi.fn<(...args: unknown[]) => void>(),
  };
  const draw = (state: BattleState, side: 0 | 1 = 0, useLayer = true) =>
    drawBattleField(
      graphics as unknown as Phaser.GameObjects.Graphics,
      layout,
      state,
      side,
      false,
      useLayer ? (layer as unknown as Phaser.GameObjects.Container) : undefined,
    );
  return { graphics, scene, layer, draw };
}

const base = { ...startTrialBattle(1).state, obstacles: [], fields: [], siege: null };
function withField(field: BattleState["fields"][number]): BattleState {
  return { ...base, fields: [field] };
}

describe("рисунки объектов поля", () => {
  it("явно сопоставляет только пять видов, не подменяя остальные", () => {
    expect(
      ["obstacle", "forceField", "fireWall", "quicksand", "mine"].map((look) =>
        fieldArtKey(look as Parameters<typeof fieldArtKey>[0]),
      ),
    ).toEqual([
      key("obstacle"),
      key("force-field"),
      key("fire-wall"),
      key("quicksand"),
      key("mine"),
    ]);
    expect(fieldArtKey("field")).toBeUndefined();
    expect(fieldArtKey("wall")).toBeUndefined();
  });

  it("рисует препятствие и каждую видимую клетку настоящих сооружений", () => {
    const r = renderer(["obstacle", "force-field", "fire-wall", "quicksand", "mine"].map(key));
    r.draw({ ...base, obstacles: [cell] });
    expect(r.scene.add.image).toHaveBeenCalledWith(
      cellCenter(layout, cell).x,
      cellCenter(layout, cell).y,
      key("obstacle"),
    );
    for (const [kind, id] of [
      ["forceField", "force-field"],
      ["fireWall", "fire-wall"],
      ["quicksand", "quicksand"],
      ["mine", "mine"],
    ] as const) {
      r.scene.add.image.mockClear();
      const cells = [cell, { col: 7, row: 6 }];
      r.draw(withField({ kind, cells, side: 0, rounds: 2 }));
      expect(r.scene.add.image).toHaveBeenCalledTimes(2);
      for (const at of cells)
        expect(r.scene.add.image).toHaveBeenCalledWith(
          cellCenter(layout, at).x,
          cellCenter(layout, at).y,
          key(id),
        );
    }
  });

  it("скрывает чужие ловушки для каждой стороны и показывает открытые", () => {
    for (const kind of ["mine", "quicksand"] as const) {
      const r = renderer([key(kind)]);
      for (const side of [0, 1] as const) {
        const state = withField({ kind, cells: [cell], side, rounds: 0, hidden: true });
        r.draw(state, side);
        expect(r.scene.add.image).toHaveBeenCalledTimes(1);
        r.scene.add.image.mockClear();
        r.draw(state, side === 0 ? 1 : 0);
        expect(r.scene.add.image).not.toHaveBeenCalled();
        r.draw(withField({ kind, cells: [cell], side, rounds: 0 }), side === 0 ? 1 : 0);
        expect(r.scene.add.image).toHaveBeenCalledTimes(1);
        r.scene.add.image.mockClear();
      }
    }
  });

  it("следует за реальным колдовством и удалением препятствия в сеансе боя", () => {
    const spell = createBattleSession(startTrialBattle(1).state);
    spell.animationDone();
    spell.chooseSpell("force-field");
    spell.tapCell(cell);
    spell.tapCell(cell);
    const state = spell.getSnapshot().state;
    const field = state.fields.find((item) => item.kind === "forceField");
    expect(field).toBeDefined();
    const r = renderer([key("force-field"), key("obstacle")]);
    r.draw(state);
    expect(
      r.scene.add.image.mock.calls.filter((call) => call[2] === key("force-field")),
    ).toHaveLength(field?.cells.length ?? 0);
    const removal = createBattleSession(startTrialBattle(1).state);
    removal.animationDone();
    const obstacle = removal.getSnapshot().state.obstacles[0];
    if (obstacle === undefined) throw new Error("нет препятствия");
    removal.chooseSpell("remove-obstacle");
    removal.tapCell(obstacle);
    removal.tapCell(obstacle);
    const after = removal.getSnapshot().state;
    expect(after.obstacles).not.toContainEqual(obstacle);
    r.scene.add.image.mockClear();
    r.draw(after);
    const point = cellCenter(layout, obstacle);
    expect(r.scene.add.image).not.toHaveBeenCalledWith(point.x, point.y, key("obstacle"));
  });

  it("перерисовка удаляет прежние рисунки и отсутствующая текстура или слой оставляют заливку", () => {
    const state = withField({ kind: "fireWall", cells: [cell], side: 0, rounds: 2 });
    const r = renderer([key("fire-wall")]);
    r.draw(state);
    r.draw(base);
    expect(r.layer.removeAll).toHaveBeenCalledTimes(2);
    expect(r.layer.removeAll).toHaveBeenCalledWith(true);
    expect(r.scene.add.image).toHaveBeenCalledTimes(1);
    const missing = renderer([]);
    missing.draw(state);
    expect(missing.scene.add.image).not.toHaveBeenCalled();
    expect(missing.graphics.fillPath).toHaveBeenCalled();
    r.scene.add.image.mockClear();
    r.draw(state, 0, false);
    expect(r.scene.add.image).not.toHaveBeenCalled();
    expect(r.graphics.fillPath).toHaveBeenCalled();
  });
});
