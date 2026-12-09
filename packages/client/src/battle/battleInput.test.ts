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
      addPointer: vi.fn<() => void>(),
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
    wasTouch: true,
    button: 0,
    buttons: 1,
    primaryDown: true,
    getDistance: () => 0,
  } as Phaser.Input.Pointer;
  const tap = vi.fn<(cell: { col: number; row: number }) => void>();
  const inspect = vi.fn<(cell: { col: number; row: number }) => void>();
  installBattleInput(scene as unknown as Phaser.Scene, () => ({ col: 3, row: 5 }), tap, inspect);
  const emit = (event: string, target = pointer) => listeners.get(event)?.(target);
  return { pointer, input: scene.input, tap, inspect, emit, hold: () => hold?.() };
}

describe("касания поля боя", () => {
  it("регистрирует дополнительные указатели Phaser", () => {
    const f = fixture();
    expect(f.input.addPointer).toHaveBeenCalledExactlyOnceWith(9);
  });

  it("два пальца отменяют удержание до отпускания обоих", () => {
    const f = fixture();
    const second = { ...f.pointer } as Phaser.Input.Pointer;
    f.emit("pointerdown");
    f.emit("pointerdown", second);
    f.hold();
    f.emit("pointerup");
    f.emit("pointerup", second);
    expect(f.inspect).not.toHaveBeenCalled();
    expect(f.tap).not.toHaveBeenCalled();
    f.emit("pointerdown");
    f.emit("pointerup");
    expect(f.tap).toHaveBeenCalledOnce();
  });

  it("повторное касание во время многопальцевого жеста не становится отдельным", () => {
    const f = fixture();
    const second = { ...f.pointer } as Phaser.Input.Pointer;
    f.emit("pointerdown");
    f.emit("pointerdown", second);
    f.emit("pointerup");
    f.emit("pointerdown");
    f.emit("pointerup");
    f.emit("pointerup", second);
    expect(f.tap).not.toHaveBeenCalled();
    f.emit("pointerdown");
    f.emit("pointerup");
    expect(f.tap).toHaveBeenCalledOnce();
  });

  it.each(["pointerup", "pointerupoutside", "cancel"])(
    "завершение второго пальца через %s не восстанавливает первый",
    (ending) => {
      const f = fixture();
      const second = { ...f.pointer } as Phaser.Input.Pointer;
      f.emit("pointerdown");
      f.emit("pointerdown", second);
      if (ending === "cancel") second.wasCanceled = true;
      f.emit(ending === "pointerupoutside" ? ending : "pointerup", second);
      f.hold();
      f.emit("pointerup");
      expect(f.inspect).not.toHaveBeenCalled();
      expect(f.tap).not.toHaveBeenCalled();
      f.emit("pointerdown");
      f.emit("pointerup");
      expect(f.tap).toHaveBeenCalledOnce();
    },
  );

  it("потеря фокуса очищает все пальцы и разрешает новое касание", () => {
    const f = fixture();
    const second = { ...f.pointer } as Phaser.Input.Pointer;
    f.emit("pointerdown");
    f.emit("pointerdown", second);
    guard.cancel();
    f.emit("pointerup");
    f.emit("pointerup", second);
    expect(f.tap).not.toHaveBeenCalled();
    f.emit("pointerdown");
    f.emit("pointerup");
    expect(f.tap).toHaveBeenCalledOnce();
  });

  it.each([1, 2])("не считает кнопку мыши %s выбором или удержанием", (button) => {
    const f = fixture();
    Object.assign(f.pointer, {
      wasTouch: false,
      button,
      buttons: button === 1 ? 4 : 2,
      primaryDown: false,
    });
    f.emit("pointerdown");
    f.hold();
    f.emit("pointerup");
    expect(f.tap).not.toHaveBeenCalled();
    expect(f.inspect).not.toHaveBeenCalled();
  });

  it("вторая кнопка мыши отменяет начатый жест", () => {
    const f = fixture();
    Object.assign(f.pointer, { wasTouch: false, button: 0, buttons: 1, primaryDown: true });
    f.emit("pointerdown");
    Object.assign(f.pointer, { button: 2, buttons: 3 });
    f.emit("pointerdown");
    f.hold();
    f.emit("pointerup");
    Object.assign(f.pointer, { button: 0, buttons: 0, primaryDown: false });
    f.emit("pointerup");
    expect(f.tap).not.toHaveBeenCalled();
    expect(f.inspect).not.toHaveBeenCalled();
    Object.assign(f.pointer, { button: 0, buttons: 1, primaryDown: true });
    f.emit("pointerdown");
    f.emit("pointerup");
    expect(f.tap).toHaveBeenCalledOnce();
  });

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

  it("сдвиг за порог с возвратом не становится удержанием или выбором", () => {
    const f = fixture();
    let distance = 0;
    Object.assign(f.pointer, { getDistance: () => distance });
    f.emit("pointerdown");
    distance = 20;
    f.emit("pointermove");
    distance = 0;
    f.emit("pointermove");
    f.hold();
    f.emit("pointerup");
    expect(f.inspect).not.toHaveBeenCalled();
    expect(f.tap).not.toHaveBeenCalled();
    f.emit("pointerdown");
    f.emit("pointerup");
    expect(f.tap).toHaveBeenCalledOnce();
  });

  it("сдвиг с возвратом не становится коротким нажатием и следующий жест работает", () => {
    const f = fixture();
    let distance = 0;
    Object.assign(f.pointer, { getDistance: () => distance });
    f.emit("pointerdown");
    distance = 13;
    f.emit("pointermove");
    distance = 0;
    f.emit("pointermove");
    f.emit("pointerup");
    expect(f.tap).not.toHaveBeenCalled();
    f.emit("pointerdown");
    f.emit("pointerup");
    expect(f.tap).toHaveBeenCalledOnce();
  });

  it("движение неизвестного указателя не отменяет текущий жест", () => {
    const f = fixture();
    const other = { ...f.pointer, getDistance: () => 50 } as Phaser.Input.Pointer;
    f.emit("pointerdown");
    f.emit("pointermove", other);
    f.emit("pointerup");
    expect(f.tap).toHaveBeenCalledOnce();
  });

  it.each([0, 6, 12])("сдвиг не больше порога (%s) сохраняет удержание и нажатие", (distance) => {
    const f = fixture();
    Object.assign(f.pointer, { getDistance: () => distance });
    f.emit("pointerdown");
    f.emit("pointermove");
    f.hold();
    f.emit("pointerup");
    expect(f.inspect).toHaveBeenCalledOnce();
    expect(f.tap).not.toHaveBeenCalled();
    f.emit("pointerdown");
    f.emit("pointermove");
    f.emit("pointerup");
    expect(f.tap).toHaveBeenCalledOnce();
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
