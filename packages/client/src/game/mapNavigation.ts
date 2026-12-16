/**
 * Связь обзорной карты с Phaser-камерой. Здесь нет игровых команд: переход меняет
 * только положение камеры, а снимок содержит границы видимой области в клетках.
 */
import type { Position } from "@homamru/core";
import { cellCenter, TILE } from "./geometry.ts";

export interface MapViewport {
  readonly mapId: string;
  readonly mapWidth: number;
  readonly mapHeight: number;
  /** Левая верхняя граница камеры в координатах клеток; может выходить за карту. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CameraViewportInput {
  readonly scrollX: number;
  readonly scrollY: number;
  readonly width: number;
  readonly height: number;
  readonly originX: number;
  readonly originY: number;
  readonly displayWidth: number;
  readonly displayHeight: number;
}

export interface NavigableCamera {
  readonly scrollX: number;
  readonly scrollY: number;
  centerOn: (x: number, y: number) => unknown;
  clampX: (x: number) => number;
  clampY: (y: number) => number;
  setScroll: (x: number, y: number) => unknown;
}

export interface MapNavigator {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => MapViewport | null;
  connect: (
    mapId: string,
    mapWidth: number,
    mapHeight: number,
    onNavigate: (cell: Position) => void,
  ) => () => void;
  setViewport: (viewport: MapViewport) => void;
  navigateTo: (mapId: string, cell: Position) => boolean;
}

interface Connection {
  readonly mapId: string;
  readonly mapWidth: number;
  readonly mapHeight: number;
  readonly onNavigate: (cell: Position) => void;
}

/** Центрирует камеру на выбранной клетке и соблюдает уже настроенные границы карты. */
export function navigateCameraToCell(camera: NavigableCamera, cell: Position): void {
  const center = cellCenter(cell);
  camera.centerOn(center.x, center.y);
  camera.setScroll(camera.clampX(camera.scrollX), camera.clampY(camera.scrollY));
}

/** Видимая камера в игровых клетках, включая Phaser camera origin и текущий масштаб. */
export function viewportFromCamera(
  map: { readonly id: string; readonly width: number; readonly height: number },
  camera: CameraViewportInput,
): MapViewport {
  return {
    mapId: map.id,
    mapWidth: map.width,
    mapHeight: map.height,
    x:
      (camera.scrollX + camera.width * camera.originX - camera.displayWidth * camera.originX) /
      TILE,
    y:
      (camera.scrollY + camera.height * camera.originY - camera.displayHeight * camera.originY) /
      TILE,
    width: camera.displayWidth / TILE,
    height: camera.displayHeight / TILE,
  };
}

/** Переводит точку SVG в клетку, включая касание у самой правой/нижней границы. */
export function mapCellAtPoint(
  clientX: number,
  clientY: number,
  rect: {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
  },
  mapWidth: number,
  mapHeight: number,
): Position | null {
  if (
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY) ||
    rect.width <= 0 ||
    rect.height <= 0 ||
    mapWidth <= 0 ||
    mapHeight <= 0 ||
    clientX < rect.left ||
    clientY < rect.top ||
    clientX > rect.left + rect.width ||
    clientY > rect.top + rect.height
  ) {
    return null;
  }
  return {
    x: Math.min(mapWidth - 1, Math.floor(((clientX - rect.left) / rect.width) * mapWidth)),
    y: Math.min(mapHeight - 1, Math.floor(((clientY - rect.top) / rect.height) * mapHeight)),
  };
}

/** Выбирает соседнюю клетку стрелкой; клавиатурный курсор остаётся в пределах карты. */
export function moveMapCursor(
  cell: Position,
  key: string,
  mapWidth: number,
  mapHeight: number,
): Position | null {
  const delta: Readonly<Record<string, Position>> = {
    ArrowUp: { x: 0, y: -1 },
    ArrowRight: { x: 1, y: 0 },
    ArrowDown: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 },
  };
  const shift = delta[key];
  if (shift === undefined || mapWidth <= 0 || mapHeight <= 0) return null;
  return {
    x: Math.max(0, Math.min(mapWidth - 1, cell.x + shift.x)),
    y: Math.max(0, Math.min(mapHeight - 1, cell.y + shift.y)),
  };
}

/** Обрезает рамку камеры краями карты; сама камера может смотреть за пределы карты. */
export function clipViewportToMap(
  viewport: Pick<MapViewport, "x" | "y" | "width" | "height">,
  mapWidth: number,
  mapHeight: number,
): Pick<MapViewport, "x" | "y" | "width" | "height"> {
  const left = Math.max(0, Math.min(mapWidth, viewport.x));
  const top = Math.max(0, Math.min(mapHeight, viewport.y));
  const right = Math.max(left, Math.min(mapWidth, viewport.x + viewport.width));
  const bottom = Math.max(top, Math.min(mapHeight, viewport.y + viewport.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function sameViewport(left: MapViewport | null, right: MapViewport): boolean {
  return (
    left !== null &&
    left.mapId === right.mapId &&
    left.mapWidth === right.mapWidth &&
    left.mapHeight === right.mapHeight &&
    left.x === right.x &&
    left.y === right.y &&
    left.width === right.width &&
    left.height === right.height
  );
}

/** Небольшое внешнее хранилище: React подписывается на видимую область, Phaser двигает камеру. */
export function createMapNavigator(): MapNavigator {
  const listeners = new Set<() => void>();
  let viewport: MapViewport | null = null;
  let connection: Connection | null = null;
  let pending: { readonly mapId: string; readonly cell: Position } | null = null;

  function publish(next: MapViewport | null): void {
    if (next === null ? viewport === null : sameViewport(viewport, next)) {
      return;
    }
    viewport = next;
    for (const listener of listeners) listener();
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot() {
      return viewport;
    },
    connect(mapId, mapWidth, mapHeight, onNavigate) {
      const current: Connection = { mapId, mapWidth, mapHeight, onNavigate };
      connection = current;
      if (viewport?.mapId !== mapId) publish(null);
      if (pending?.mapId === mapId) {
        const destination = pending.cell;
        pending = null;
        if (destination.x < mapWidth && destination.y < mapHeight) onNavigate(destination);
      }
      return () => {
        if (connection !== current) return;
        connection = null;
        if (pending?.mapId === mapId) pending = null;
        if (viewport?.mapId === mapId) publish(null);
      };
    },
    setViewport(next) {
      if (connection?.mapId === next.mapId) publish(next);
    },
    navigateTo(mapId, cell) {
      if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y) || cell.x < 0 || cell.y < 0) {
        return false;
      }
      if (connection?.mapId === mapId) {
        if (cell.x >= connection.mapWidth || cell.y >= connection.mapHeight) return false;
        connection.onNavigate(cell);
        return true;
      }
      pending = { mapId, cell };
      return true;
    },
  };
}
