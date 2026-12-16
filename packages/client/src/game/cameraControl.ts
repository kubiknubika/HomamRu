/**
 * Управление камерой: перетаскивание двигает карту, щипок и колесо мыши
 * меняют масштаб, короткое касание без сдвига считается выбором клетки.
 */
import * as Phaser from "phaser";
import { createPointerGuard } from "./pointerGuard.ts";
import { isPrimaryPress } from "./pointerButton.ts";
import { CAMERA_MARGIN_PX, cameraBounds, clampZoom, NORMAL_ZOOM } from "./geometry.ts";

/** Сдвиг пальца в пикселях экрана, после которого касание уже не выбор клетки. */
const TAP_SLOP = 10;
const WHEEL_ZOOM_SPEED = 0.0015;
/** Сколько держать палец на месте, чтобы это стало удержанием (как в бою). */
const HOLD_MS = 450;

export interface CameraControlOptions {
  readonly worldWidth: number;
  readonly worldHeight: number;
  /** Вызывается при коротком касании; координаты — в мире. */
  readonly onTap: (worldX: number, worldY: number) => void;
  /** Вызывается, когда палец держат на месте; после этого отпускание — не касание. */
  readonly onHold: (worldX: number, worldY: number) => void;
  /** Камера сдвинулась или изменила масштаб: обновить рамку обзора на мини-карте. */
  readonly onViewportChange?: () => void;
}

export function installCameraControl(scene: Phaser.Scene, options: CameraControlOptions): void {
  const camera = scene.cameras.main;
  const input = scene.input;
  // Отслеживаем все поддерживаемые Phaser пальцы, даже если жест уже отменён.
  input.addPointer(9);

  const started = new Set<Phaser.Input.Pointer>();
  let pinchDistance = 0;
  /** Жест уже двигал или масштабировал карту — отпускание не считается касанием. */
  let gestureMoved = false;
  let gestureCanceled = false;
  let hold: Phaser.Time.TimerEvent | undefined;
  const guard = createPointerGuard(scene, () => {
    started.clear();
    pinchDistance = 0;
    gestureMoved = false;
    gestureCanceled = false;
    hold?.remove();
    hold = undefined;
  });

  function onDown(pointer: Phaser.Input.Pointer): void {
    if (!isPrimaryPress(pointer)) {
      finish(pointer, false);
      return;
    }
    started.add(pointer);
    guard.begin(pointer);
    hold?.remove();
    if (started.size > 1) {
      gestureMoved = true;
      if (started.size > 2 || [...started].some((active) => !active.wasTouch)) {
        gestureCanceled = true;
      } else if (!gestureCanceled) {
        const [first, second] = touches();
        if (first !== undefined && second !== undefined) {
          pinchDistance = Phaser.Math.Distance.Between(first.x, first.y, second.x, second.y);
        }
      }
      return;
    }
    hold = scene.time.delayedCall(HOLD_MS, () => {
      // Палец всё ещё на месте: это удержание, и отпускание уже не выбор клетки.
      if (
        pointer.isDown &&
        !gestureMoved &&
        !gestureCanceled &&
        pointer.getDistance() < TAP_SLOP &&
        guard.allowed(pointer)
      ) {
        gestureMoved = true;
        const point = camera.getWorldPoint(pointer.x, pointer.y);
        options.onHold(point.x, point.y);
      }
    });
  }

  function applyBounds(): void {
    const margin = CAMERA_MARGIN_PX / camera.zoom;
    const horizontal = cameraBounds(options.worldWidth, camera.displayWidth, margin);
    const vertical = cameraBounds(options.worldHeight, camera.displayHeight, margin);
    camera.setBounds(horizontal.start, vertical.start, horizontal.size, vertical.size);
    camera.setScroll(camera.clampX(camera.scrollX), camera.clampY(camera.scrollY));
    options.onViewportChange?.();
  }

  function setZoom(zoom: number): void {
    camera.setZoom(clampZoom(zoom));
    applyBounds();
  }

  function touches(): Phaser.Input.Pointer[] {
    return [...started].filter((pointer) => pointer.wasTouch && pointer.isDown);
  }

  function onMove(pointer: Phaser.Input.Pointer): void {
    if (!pointer.isDown || !started.has(pointer)) return;
    if ([...started].some((active) => !guard.allowed(active))) gestureCanceled = true;
    if (gestureCanceled) return;
    const [first, second] = touches();
    if (first !== undefined && second !== undefined) {
      const distance = Phaser.Math.Distance.Between(first.x, first.y, second.x, second.y);
      if (pinchDistance > 0) {
        setZoom(camera.zoom * (distance / pinchDistance));
      }
      pinchDistance = distance;
      gestureMoved = true;
      return;
    }
    pinchDistance = 0;
    if (pointer.getDistance() < TAP_SLOP && !gestureMoved) {
      return;
    }
    gestureMoved = true;
    const dx = (pointer.x - pointer.prevPosition.x) / camera.zoom;
    const dy = (pointer.y - pointer.prevPosition.y) / camera.zoom;
    camera.setScroll(camera.clampX(camera.scrollX - dx), camera.clampY(camera.scrollY - dy));
    options.onViewportChange?.();
  }

  function finish(pointer: Phaser.Input.Pointer, inside: boolean): void {
    const wasStarted = started.delete(pointer);
    if (!wasStarted) return;
    const permitted = guard.allowed(pointer);
    guard.end(pointer);
    hold?.remove();
    pinchDistance = 0;
    const stillTouching = started.size > 0;
    if (!inside || !permitted) gestureCanceled = true;
    if (
      inside &&
      permitted &&
      !gestureCanceled &&
      !gestureMoved &&
      !stillTouching &&
      pointer.getDistance() < TAP_SLOP
    ) {
      const point = camera.getWorldPoint(pointer.x, pointer.y);
      options.onTap(point.x, point.y);
    }
    if (!stillTouching) {
      gestureMoved = false;
      gestureCanceled = false;
    }
  }

  function onUp(pointer: Phaser.Input.Pointer): void {
    // Phaser передаёт отмену касания через POINTER_UP; это не выбор клетки.
    finish(pointer, !pointer.wasCanceled && (pointer.wasTouch || pointer.button === 0));
  }

  // Отпускание над HTML-интерфейсом или за холстом отменяет жест, а не выбирает клетку.
  function onUpOutside(pointer: Phaser.Input.Pointer): void {
    finish(pointer, false);
  }

  function onWheel(_pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number): void {
    // Колесо может изменить масштаб: отпускание уже не относится к исходной клетке.
    if (dy !== 0 && started.size > 0) {
      gestureCanceled = true;
      hold?.remove();
    }
    setZoom(camera.zoom * Math.exp(-dy * WHEEL_ZOOM_SPEED));
  }

  input.on(Phaser.Input.Events.POINTER_DOWN, onDown);
  input.on(Phaser.Input.Events.POINTER_MOVE, onMove);
  input.on(Phaser.Input.Events.POINTER_UP, onUp);
  input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, onUpOutside);
  input.on(Phaser.Input.Events.POINTER_WHEEL, onWheel);
  scene.scale.on(Phaser.Scale.Events.RESIZE, applyBounds);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, applyBounds);
  });

  setZoom(NORMAL_ZOOM);
}
