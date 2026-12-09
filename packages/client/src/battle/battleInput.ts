import type { Cell } from "@homamru/core";
import type * as Phaser from "phaser";
import { createPointerGuard } from "../game/pointerGuard.ts";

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
  let pressed: Phaser.Input.Pointer | undefined;
  let hold: Phaser.Time.TimerEvent | undefined;
  let held = false;
  const guard = createPointerGuard(scene, () => {
    pressed = undefined;
    hold?.remove();
    hold = undefined;
    held = false;
  });

  function onDown(pointer: Phaser.Input.Pointer): void {
    if (pressed !== undefined) {
      guard.end(pressed);
      hold?.remove();
      pressed = undefined;
      return;
    }
    pressed = pointer;
    guard.begin(pointer);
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

  function finish(pointer: Phaser.Input.Pointer, inside: boolean): void {
    if (pressed !== pointer) return;
    const permitted = guard.allowed(pointer);
    guard.end(pointer);
    pressed = undefined;
    hold?.remove();
    if (!inside || !permitted || pointer.wasCanceled || held || pointer.getDistance() > HOLD_SLOP)
      return;
    const cell = cellUnder(pointer);
    if (cell !== null) tap(cell);
  }

  scene.input.on("pointerdown", onDown);
  scene.input.on("pointerup", (pointer: Phaser.Input.Pointer) => finish(pointer, true));
  scene.input.on("pointerupoutside", (pointer: Phaser.Input.Pointer) => finish(pointer, false));
}
