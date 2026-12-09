import type * as Phaser from "phaser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installBattleInput } from "./battleInput.ts";

const guard = vi.hoisted(() => ({
  cancel: () => {},
  begin: vi.fn<(pointer: Phaser.Input.Pointer) => void>(),
  end: vi.fn<(pointer: Phaser.Input.Pointer) => void>(),
  allowed: vi.fn<(pointer: Phaser.Input.Pointer) => boolean>(),
}));
vi.mock("../game/pointerGuard.ts", () => ({
  createPointerGuard: (_scene: Phaser.Scene, cancel: () => void) => {
    guard.cancel = cancel;
    return guard;
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  guard.allowed.mockReturnValue(true);
});

function fixture() {
  const listeners = new Map<string, (pointer: Phaser.Input.Pointer) => void>();
  let hold: (() => void) | undefined;
  const scene = {
    input: {
      on: (event: string, callback: (pointer: Phaser.Input.Pointer) => void) =>
        listeners.set(event, callback),
    },
    time: {
      delayedCall: (_delay: number, callback: () => void) => {
        hold = callback;
        return {
          remove: () => {
            hold = undefined;
          },
        };
      },
    },
  };
  const pointer = {
    isDown: true,
    wasCanceled: false,
    getDistance: () => 0,
  } as Phaser.Input.Pointer;
  const tap = vi.fn<(cell: { col: number; row: number }) => void>();
  const inspect = vi.fn<(cell: { col: number; row: number }) => void>();
  installBattleInput(scene as unknown as Phaser.Scene, () => ({ col: 3, row: 5 }), tap, inspect);
  const emit = (event: string) => listeners.get(event)?.(pointer);
  return { pointer, tap, inspect, emit, hold: () => hold?.() };
}

describe("касания поля боя", () => {
  it("прерывание очищает удержание и отпускание, затем новый жест работает", () => {
    const f = fixture();
    f.emit("pointerdown");
    guard.cancel();
    f.hold();
    f.emit("pointerup");
    expect(f.tap).not.toHaveBeenCalled();
    expect(f.inspect).not.toHaveBeenCalled();
    f.emit("pointerdown");
    f.emit("pointerup");
    expect(f.tap).toHaveBeenCalledOnce();
  });

  it("выбирает клетку только после начатого на поле жеста", () => {
    const f = fixture();
    f.emit("pointerup");
    expect(f.tap).not.toHaveBeenCalled();
    f.emit("pointerdown");
    f.emit("pointerup");
    expect(f.tap).toHaveBeenCalledExactlyOnceWith({ col: 3, row: 5 });
    expect(guard.end).toHaveBeenCalledExactlyOnceWith(f.pointer);
  });

  it.each(["pointerupoutside", "cancel", "covered"])("прерывает жест: %s", (failure) => {
    const f = fixture();
    f.emit("pointerdown");
    if (failure === "cancel") f.pointer.wasCanceled = true;
    if (failure === "covered") guard.allowed.mockReturnValue(false);
    f.emit(failure === "pointerupoutside" ? failure : "pointerup");
    f.hold();
    expect(f.tap).not.toHaveBeenCalled();
    expect(f.inspect).not.toHaveBeenCalled();
    expect(guard.end).toHaveBeenCalledExactlyOnceWith(f.pointer);
  });

  it("удержание осматривает клетку, но отпускание не выбирает её", () => {
    const f = fixture();
    f.emit("pointerdown");
    f.hold();
    f.emit("pointerup");
    expect(f.inspect).toHaveBeenCalledExactlyOnceWith({ col: 3, row: 5 });
    expect(f.tap).not.toHaveBeenCalled();
  });

  it("удержание под окном не осматривает клетку", () => {
    const f = fixture();
    f.emit("pointerdown");
    guard.allowed.mockReturnValue(false);
    f.hold();
    f.emit("pointerup");
    expect(f.inspect).not.toHaveBeenCalled();
    expect(f.tap).not.toHaveBeenCalled();
  });
});
