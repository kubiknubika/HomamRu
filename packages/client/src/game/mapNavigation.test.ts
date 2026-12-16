import type { Position } from "@homamru/core";
import { describe, expect, it, vi } from "vitest";
import {
  clipViewportToMap,
  createMapNavigator,
  mapCellAtPoint,
  moveMapCursor,
  navigateCameraToCell,
  viewportFromCamera,
} from "./mapNavigation.ts";

const VIEW = {
  mapId: "test-map",
  mapWidth: 20,
  mapHeight: 12,
  x: -2,
  y: 3,
  width: 8,
  height: 5,
} as const;

describe("обзорная навигация карты", () => {
  it("пересчитывает экранную камеру с учётом масштаба и origin в клетки", () => {
    expect(
      viewportFromCamera(
        { id: "test-map", width: 20, height: 12 },
        {
          scrollX: 100,
          scrollY: 40,
          width: 800,
          height: 600,
          originX: 0.5,
          originY: 0.5,
          displayWidth: 400,
          displayHeight: 300,
        },
      ),
    ).toEqual({
      mapId: "test-map",
      mapWidth: 20,
      mapHeight: 12,
      x: 4.6875,
      y: 2.96875,
      width: 6.25,
      height: 4.6875,
    });
  });

  it("центрирует камеру по клетке и соблюдает установленные пределы", () => {
    let scrollX = 0;
    let scrollY = 0;
    const camera = {
      get scrollX() {
        return scrollX;
      },
      get scrollY() {
        return scrollY;
      },
      centerOn: vi.fn<(x: number, y: number) => void>((x, y) => {
        scrollX = x - 100;
        scrollY = y - 50;
      }),
      clampX: vi.fn<(x: number) => number>((x) => Math.min(x, 180)),
      clampY: vi.fn<(y: number) => number>((y) => Math.min(y, 140)),
      setScroll: vi.fn<(x: number, y: number) => void>((x, y) => {
        scrollX = x;
        scrollY = y;
      }),
    };
    navigateCameraToCell(camera, { x: 4, y: 3 });

    expect(camera.centerOn).toHaveBeenCalledExactlyOnceWith(288, 224);
    expect(camera.clampX).toHaveBeenCalledExactlyOnceWith(188);
    expect(camera.clampY).toHaveBeenCalledExactlyOnceWith(174);
    expect(camera.setScroll).toHaveBeenCalledExactlyOnceWith(180, 140);
  });

  it("переводит касание из доли SVG в клетку и не принимает точку снаружи", () => {
    const rect = { left: 10, top: 20, width: 200, height: 120 };
    expect(mapCellAtPoint(60, 50, rect, 20, 12)).toEqual({ x: 5, y: 3 });
    expect(mapCellAtPoint(210, 140, rect, 20, 12)).toEqual({ x: 19, y: 11 });
    expect(mapCellAtPoint(9, 50, rect, 20, 12)).toBeNull();
    expect(mapCellAtPoint(60, 50, { ...rect, width: 0 }, 20, 12)).toBeNull();
  });

  it("навигация стрелками выбирает соседнюю клетку, не выходя за край", () => {
    expect(moveMapCursor({ x: 4, y: 3 }, "ArrowUp", 20, 12)).toEqual({ x: 4, y: 2 });
    expect(moveMapCursor({ x: 0, y: 0 }, "ArrowLeft", 20, 12)).toEqual({ x: 0, y: 0 });
    expect(moveMapCursor({ x: 19, y: 11 }, "ArrowRight", 20, 12)).toEqual({ x: 19, y: 11 });
    expect(moveMapCursor({ x: 0, y: 0 }, "Enter", 20, 12)).toBeNull();
  });

  it("обрезает рамку камеры у края и показывает только пересечение с картой", () => {
    expect(clipViewportToMap(VIEW, 20, 12)).toEqual({ x: 0, y: 3, width: 6, height: 5 });
    expect(clipViewportToMap({ x: 30, y: 20, width: 6, height: 4 }, 20, 12)).toEqual({
      x: 20,
      y: 12,
      width: 0,
      height: 0,
    });
  });

  it("держит актуальную рамку, оповещает React только об изменении и сбрасывается при отключении", () => {
    const navigation = createMapNavigator();
    const listener = vi.fn<() => void>();
    const unsubscribe = navigation.subscribe(listener);
    const disconnect = navigation.connect("test-map", 20, 12, vi.fn());

    navigation.setViewport(VIEW);
    navigation.setViewport(VIEW);
    expect(navigation.getSnapshot()).toEqual(VIEW);
    expect(listener).toHaveBeenCalledTimes(1);

    disconnect();
    expect(navigation.getSnapshot()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it("переносит запрос, пришедший до создания сцены, и отбрасывает выход за карту", () => {
    const navigation = createMapNavigator();
    const onNavigate = vi.fn<(cell: Position) => void>();
    expect(navigation.navigateTo("test-map", { x: 4, y: 7 })).toBe(true);
    const disconnect = navigation.connect("test-map", 20, 12, onNavigate);
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith({ x: 4, y: 7 });

    expect(navigation.navigateTo("test-map", { x: 20, y: 0 })).toBe(false);
    expect(navigation.navigateTo("test-map", { x: -1, y: 0 })).toBe(false);
    expect(navigation.navigateTo("test-map", { x: 1.5, y: 0 })).toBe(false);
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith({ x: 4, y: 7 });
    disconnect();
  });

  it("устаревшее отключение не сбрасывает более новую сцену", () => {
    const navigation = createMapNavigator();
    const oldDisconnect = navigation.connect("old", 8, 8, vi.fn<(cell: Position) => void>());
    const newNavigate = vi.fn<(cell: Position) => void>();
    const newDisconnect = navigation.connect("new", 10, 10, newNavigate);
    oldDisconnect();

    navigation.setViewport({
      mapId: "new",
      mapWidth: 10,
      mapHeight: 10,
      x: 2,
      y: 3,
      width: 4,
      height: 5,
    });
    expect(navigation.getSnapshot()?.mapId).toBe("new");
    expect(navigation.navigateTo("new", { x: 9, y: 9 })).toBe(true);
    expect(newNavigate).toHaveBeenCalledExactlyOnceWith({ x: 9, y: 9 });
    newDisconnect();
  });
});
