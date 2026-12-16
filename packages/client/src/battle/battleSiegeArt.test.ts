import type * as Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import { battleAssetKey } from "./battleAssets.ts";
import { GATE_INNER, GATE_OUTER, wallPartCell } from "@homamru/core";
import { drawBattleField, gateArtKey, wallArtKey } from "./battleFieldView.ts";
import { cellCenter, layoutOf } from "./battleGeometry.ts";
import { createBattleGround } from "./battleGround.ts";
import { place } from "./testkit.ts";
import { startTrialBattle } from "./trialBattle.ts";

const layout = layoutOf({ x: 0, y: 0, width: 900, height: 450 });

function at(part: "wall1" | "wall2" | "wall3") {
  const cell = wallPartCell(part);
  if (cell === null) throw new Error("нет клетки стены");
  return cellCenter(layout, cell);
}

function fakeField(towerAvailable: boolean, walls: readonly string[] = []) {
  const image = { setDisplaySize: vi.fn<(...args: unknown[]) => void>().mockReturnThis() };
  const scene = {
    textures: {
      exists: vi.fn<(key: string) => boolean>(
        (key) =>
          (key === battleAssetKey("field", "tower") && towerAvailable) || walls.includes(key),
      ),
    },
    add: {
      image: vi.fn<(...args: unknown[]) => typeof image>(() => image),
      triangle: vi.fn<(...args: unknown[]) => object>(() => ({})),
    },
  };
  const graphics = {
    scene,
    clear: vi.fn<(...args: unknown[]) => void>(),
    lineStyle: vi.fn<(...args: unknown[]) => void>(),
    fillStyle: vi.fn<(...args: unknown[]) => void>(),
    fillPath: vi.fn<(...args: unknown[]) => void>(),
    fillEllipse: vi.fn<(...args: unknown[]) => void>(),
    strokePath: vi.fn<(...args: unknown[]) => void>(),
    beginPath: vi.fn<(...args: unknown[]) => void>(),
    moveTo: vi.fn<(...args: unknown[]) => void>(),
    lineTo: vi.fn<(...args: unknown[]) => void>(),
    closePath: vi.fn<(...args: unknown[]) => void>(),
    fillRect: vi.fn<(...args: unknown[]) => void>(),
    fillTriangle: vi.fn<(...args: unknown[]) => void>(),
  };
  const layer = {
    removeAll: vi.fn<(...args: unknown[]) => void>(),
    add: vi.fn<(...args: unknown[]) => void>(),
  };
  return { scene, graphics, layer, image };
}

describe("необязательное оформление осады", () => {
  it("выбирает отдельную землю, не заменяя её травой при отсутствии", () => {
    const exists = vi.fn<(key: string) => boolean>(() => false);
    const scene = {
      textures: { exists, remove: vi.fn<(...args: unknown[]) => void>() },
    } as unknown as Phaser.Scene;
    expect(createBattleGround(scene, layout, startTrialBattle(1, "siege").state)).toBeUndefined();
    expect(exists).toHaveBeenCalledWith(battleAssetKey("field", "siege"));
    expect(exists).not.toHaveBeenCalledWith(battleAssetKey("field", "grass"));
    exists.mockClear();
    expect(createBattleGround(scene, layout, startTrialBattle(1).state)).toBeUndefined();
    expect(exists).toHaveBeenCalledWith(battleAssetKey("field", "grass"));
    expect(exists).not.toHaveBeenCalledWith(battleAssetKey("field", "siege"));
  });

  it("доступная текстура осады обрезается по сетке и кладётся под поле", () => {
    class ImageSource {
      readonly marker = "image";
    }
    class CanvasSource {
      readonly marker = "canvas";
    }
    vi.stubGlobal("HTMLImageElement", ImageSource);
    vi.stubGlobal("HTMLCanvasElement", CanvasSource);
    try {
      const source = new ImageSource();
      const context = {
        beginPath: vi.fn<(...args: unknown[]) => void>(),
        moveTo: vi.fn<(...args: unknown[]) => void>(),
        lineTo: vi.fn<(...args: unknown[]) => void>(),
        closePath: vi.fn<(...args: unknown[]) => void>(),
        clip: vi.fn<(...args: unknown[]) => void>(),
        drawImage: vi.fn<(...args: unknown[]) => void>(),
      };
      const texture = { getContext: () => context, refresh: vi.fn<(...args: unknown[]) => void>() };
      const image = {
        setOrigin: vi.fn<(...args: unknown[]) => void>().mockReturnThis(),
        setDepth: vi.fn<(...args: unknown[]) => void>().mockReturnThis(),
      };
      const scene = {
        textures: {
          exists: vi.fn<(key: string) => boolean>(
            (key) => key === battleAssetKey("field", "siege"),
          ),
          get: vi.fn<(key: string) => { getSourceImage: () => ImageSource }>(() => ({
            getSourceImage: () => source,
          })),
          createCanvas: vi.fn<(...args: unknown[]) => typeof texture>(() => texture),
        },
        add: { image: vi.fn<(...args: unknown[]) => typeof image>(() => image) },
      };
      expect(
        createBattleGround(
          scene as unknown as Phaser.Scene,
          layout,
          startTrialBattle(1, "siege").state,
        ),
      ).toBe(image);
      expect(scene.textures.get).toHaveBeenCalledWith(battleAssetKey("field", "siege"));
      expect(context.closePath).toHaveBeenCalledTimes(15 * 11);
      expect(context.clip).toHaveBeenCalledOnce();
      expect(context.drawImage).toHaveBeenCalledWith(
        source,
        0,
        0,
        expect.any(Number),
        expect.any(Number),
      );
      expect(texture.refresh).toHaveBeenCalledOnce();
      expect(image.setDepth).toHaveBeenCalledWith(-1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("рисует доступные башни поверх поля и убирает уничтоженную при перерисовке", () => {
    const { scene, graphics, layer } = fakeField(true);
    const state = startTrialBattle(1, "siege").state;
    if (state.siege === null) throw new Error("ожидалась осада");
    const draw = (next: typeof state) =>
      drawBattleField(
        graphics as unknown as Phaser.GameObjects.Graphics,
        layout,
        next,
        0,
        true,
        layer as unknown as Phaser.GameObjects.Container,
      );
    draw(state);
    expect(layer.removeAll).toHaveBeenCalledWith(true);
    expect(scene.add.image).toHaveBeenCalledTimes(3);
    expect(scene.add.image).toHaveBeenCalledWith(
      expect.any(Number),
      expect.any(Number),
      battleAssetKey("field", "tower"),
    );
    expect(scene.add.triangle).toHaveBeenCalledTimes(3);
    expect(graphics.fillRect).not.toHaveBeenCalled();
    scene.add.image.mockClear();
    draw({ ...state, siege: { ...state.siege, health: { ...state.siege.health, keep: 0 } } });
    expect(layer.removeAll).toHaveBeenCalledTimes(2);
    expect(scene.add.image).toHaveBeenCalledTimes(2);
    scene.add.image.mockClear();
    draw(startTrialBattle(1).state);
    expect(scene.add.image).not.toHaveBeenCalled();
  });

  it("цельные и повреждённые стены выбирают точный рисунок, пролом не закрывается", () => {
    const intact = battleAssetKey("field", "wall");
    const cracked = battleAssetKey("field", "wall-cracked");
    expect(wallArtKey("wall")).toBe(intact);
    expect(wallArtKey("segment")).toBe(intact);
    expect(wallArtKey("cracked")).toBe(cracked);
    for (const look of ["field", "gate", "gateOpen", "moat", "obstacle"] as const) {
      expect(wallArtKey(look)).toBeUndefined();
    }
    const { scene, graphics, layer } = fakeField(false, [intact, cracked]);
    const base = startTrialBattle(1, "siege").state;
    if (base.siege === null) throw new Error("ожидалась осада");
    const state = {
      ...base,
      siege: { ...base.siege, health: { ...base.siege.health, wall1: 3, wall2: 1, wall3: 0 } },
    };
    const draw = () =>
      drawBattleField(
        graphics as unknown as Phaser.GameObjects.Graphics,
        layout,
        state,
        0,
        true,
        layer as unknown as Phaser.GameObjects.Container,
      );
    draw();
    expect(scene.add.image).toHaveBeenCalledWith(at("wall1").x, at("wall1").y, intact);
    expect(scene.add.image).toHaveBeenCalledWith(at("wall2").x, at("wall2").y, cracked);
    expect(scene.add.image).not.toHaveBeenCalledWith(at("wall3").x, at("wall3").y, intact);
    expect(scene.add.image).not.toHaveBeenCalledWith(at("wall3").x, at("wall3").y, cracked);
    // Верхняя башня стоит на вечной стене: её заглушка должна оставаться поверх стены.
    const upperTower = cellCenter(layout, { col: 11, row: 0 });
    expect(scene.add.image).not.toHaveBeenCalledWith(upperTower.x, upperTower.y, intact);
    expect(graphics.fillRect).toHaveBeenCalledTimes(3);
    expect(layer.removeAll).toHaveBeenCalledWith(true);
    scene.add.image.mockClear();
    scene.textures.exists.mockImplementation((key) => key === intact);
    draw();
    expect(scene.add.image).not.toHaveBeenCalledWith(at("wall2").x, at("wall2").y, intact);
    expect(scene.add.image).not.toHaveBeenCalledWith(at("wall2").x, at("wall2").y, cracked);
    expect(scene.add.image).toHaveBeenCalledWith(at("wall1").x, at("wall1").y, intact);
    expect(layer.removeAll).toHaveBeenCalledTimes(2);
    scene.add.image.mockClear();
    drawBattleField(
      graphics as unknown as Phaser.GameObjects.Graphics,
      layout,
      { ...state, siege: { ...state.siege, health: { ...state.siege.health, upperTower: 0 } } },
      0,
      true,
      layer as unknown as Phaser.GameObjects.Container,
    );
    expect(scene.add.image).toHaveBeenCalledWith(upperTower.x, upperTower.y, intact);
  });

  it("ворота отображают одно изображение точного состояния, разрушенные исчезают", () => {
    const closed = battleAssetKey("field", "gate");
    const open = battleAssetKey("field", "gate-open");
    expect(gateArtKey("gate", GATE_INNER)).toBe(closed);
    expect(gateArtKey("gateOpen", GATE_INNER)).toBe(open);
    expect(gateArtKey("gate", GATE_OUTER)).toBeUndefined();
    expect(gateArtKey("field", GATE_INNER)).toBeUndefined();
    const { scene, graphics, layer } = fakeField(false, [closed, open]);
    const state = startTrialBattle(1, "siege").state;
    if (state.siege === null) throw new Error("ожидалась осада");
    const draw = (next: typeof state) =>
      drawBattleField(
        graphics as unknown as Phaser.GameObjects.Graphics,
        layout,
        next,
        0,
        true,
        layer as unknown as Phaser.GameObjects.Container,
      );
    const inner = cellCenter(layout, GATE_INNER);
    draw(state);
    expect(scene.add.image).toHaveBeenCalledExactlyOnceWith(inner.x, inner.y, closed);
    scene.add.image.mockClear();
    draw(place(state, { b1: [GATE_INNER.col, GATE_INNER.row] }));
    expect(scene.add.image).toHaveBeenCalledExactlyOnceWith(inner.x, inner.y, open);
    scene.add.image.mockClear();
    draw({ ...state, siege: { ...state.siege, health: { ...state.siege.health, gate: 0 } } });
    expect(scene.add.image).not.toHaveBeenCalled();
    scene.textures.exists.mockImplementation((key) => key === closed);
    draw(place(state, { b1: [GATE_INNER.col, GATE_INNER.row] }));
    expect(scene.add.image).not.toHaveBeenCalled();
    expect(layer.removeAll).toHaveBeenCalledTimes(4);
  });

  it("волны только в клетках рва, не на мосту и не в бою без рва", () => {
    const key = battleAssetKey("field", "moat");
    const { scene, graphics, layer } = fakeField(false, [key]);
    const state = startTrialBattle(1, "siege").state;
    if (state.siege === null) throw new Error("ожидалась осада");
    const draw = (next: typeof state) =>
      drawBattleField(
        graphics as unknown as Phaser.GameObjects.Graphics,
        layout,
        next,
        0,
        true,
        layer as unknown as Phaser.GameObjects.Container,
      );
    draw(state);
    expect(scene.add.image).toHaveBeenCalledTimes(10);
    expect(scene.add.image).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), key);
    const bridge = cellCenter(layout, { col: 8, row: 5 });
    expect(scene.add.image).not.toHaveBeenCalledWith(bridge.x, bridge.y, key);
    expect(graphics.fillStyle).toHaveBeenCalledWith(0x2f5d8a, 1);
    scene.add.image.mockClear();
    draw({ ...state, siege: { ...state.siege, moat: false } });
    expect(scene.add.image).not.toHaveBeenCalled();
    draw(startTrialBattle(1).state);
    expect(scene.add.image).not.toHaveBeenCalled();
    scene.textures.exists.mockReturnValue(false);
    draw(state);
    expect(scene.add.image).not.toHaveBeenCalled();
    expect(layer.removeAll).toHaveBeenCalledTimes(4);
  });

  it("если башни отсутствуют или повреждены, остаются прежние квадраты и синие флаги", () => {
    const { scene, graphics, layer } = fakeField(false);
    drawBattleField(
      graphics as unknown as Phaser.GameObjects.Graphics,
      layout,
      startTrialBattle(1, "siege").state,
      0,
      false,
      layer as unknown as Phaser.GameObjects.Container,
    );
    expect(layer.removeAll).toHaveBeenCalledWith(true);
    expect(scene.add.image).not.toHaveBeenCalled();
    expect(graphics.fillRect).toHaveBeenCalledTimes(3);
    expect(graphics.fillTriangle).toHaveBeenCalledTimes(3);
  });
});
