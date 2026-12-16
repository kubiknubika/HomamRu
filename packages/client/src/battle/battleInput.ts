import type { Cell } from "@homamru/core";
import type * as Phaser from "phaser";
import { createPointerGuard } from "../game/pointerGuard.ts";
import { isPrimaryPress } from "../game/pointerButton.ts";

const HOLD_MS = 500;
/** Сдвиг пальца, после которого касание уже не считается ни нажатием, ни удержанием. */
const HOLD_SLOP = 12;

/** Касания поля: отмена и окно поверх холста не превращаются в игровой ход. */
export function installBattleInput(
  scene: Phaser.Scene,
  cellUnder: (pointer: Phaser.Input.Pointer) => Cell | null,
  tap: (cell: Cell) => void,
  inspect: (cell: Cell) => void,
): void {
  // Отслеживаем все поддерживаемые Phaser пальцы, пока жест не закончился.
  scene.input.addPointer(9);
  const started = new Set<Phaser.Input.Pointer>();
  let canceled = false;
  let hold: Phaser.Time.TimerEvent | undefined;
  let held = false;
  const guard = createPointerGuard(scene, () => {
    started.clear();
    canceled = false;
    hold?.remove();
    hold = undefined;
    held = false;
  });

  function onDown(pointer: Phaser.Input.Pointer): void {
    if (!isPrimaryPress(pointer)) {
      finish(pointer, false);
      return;
    }
    started.add(pointer);
    guard.begin(pointer);
    if (started.size > 1 || canceled) {
      canceled = true;
      hold?.remove();
      return;
    }
    held = false;
    const cell = cellUnder(pointer);
    if (cell === null) return;
    hold = scene.time.delayedCall(HOLD_MS, () => {
      if (pointer.isDown && pointer.getDistance() <= HOLD_SLOP && guard.allowed(pointer)) {
        held = true;
        inspect(cell);
      }
    });
  }

  function onMove(pointer: Phaser.Input.Pointer): void {
    if (started.has(pointer) && pointer.getDistance() > HOLD_SLOP) {
      // Возврат к исходной точке не делает перетаскивание нажатием.
      canceled = true;
      hold?.remove();
    }
  }

  function finish(pointer: Phaser.Input.Pointer, inside: boolean): void {
    if (!started.delete(pointer)) return;
    const permitted = guard.allowed(pointer);
    guard.end(pointer);
    hold?.remove();
    const shouldTap =
      inside &&
      permitted &&
      !pointer.wasCanceled &&
      !canceled &&
      !held &&
      pointer.getDistance() <= HOLD_SLOP;
    if (started.size === 0) canceled = false;
    if (!shouldTap) return;
    const cell = cellUnder(pointer);
    if (cell !== null) tap(cell);
  }

  scene.input.on("pointerdown", onDown);
  scene.input.on("pointermove", onMove);
  scene.input.on("pointerup", (pointer: Phaser.Input.Pointer) =>
    finish(pointer, pointer.wasTouch || pointer.button === 0),
  );
  scene.input.on("pointerupoutside", (pointer: Phaser.Input.Pointer) => finish(pointer, false));
}
