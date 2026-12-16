import type * as Phaser from "phaser";
import { describe, expect, it } from "vitest";
import { isPrimaryPress } from "./pointerButton.ts";

describe("основное нажатие", () => {
  it.each([
    [true, 0, 1, true, true],
    [false, 0, 1, true, true],
    [false, 1, 4, false, false],
    [false, 2, 2, false, false],
    [false, 0, 3, true, false],
    [false, 0, 2, false, false],
  ])(
    "касание %s, кнопка %s, маска %s, основная %s → %s",
    (wasTouch, button, buttons, primaryDown, expected) => {
      const pointer = { wasTouch, button, buttons, primaryDown } as Phaser.Input.Pointer;
      expect(isPrimaryPress(pointer)).toBe(expected);
    },
  );
});
