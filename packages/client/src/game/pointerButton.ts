import type * as Phaser from "phaser";

/** Касание или единственная основная кнопка мыши; другие кнопки не игровой жест. */
export function isPrimaryPress(pointer: Phaser.Input.Pointer): boolean {
  return pointer.wasTouch || (pointer.button === 0 && pointer.buttons === 1 && pointer.primaryDown);
}
