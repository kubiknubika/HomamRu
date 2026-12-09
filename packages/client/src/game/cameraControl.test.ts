import type * as Phaser from "phaser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installCameraControl } from "./cameraControl.ts";

const guard = vi.hoisted(() => ({
  cancel: () => {},
  begin: vi.fn<(pointer: Phaser.Input.Pointer) => void>(),
  allowed: vi.fn<(pointer: Phaser.Input.Pointer) => boolean>(),
  end: vi.fn<(pointer: Phaser.Input.Pointer) => void>(),
}));
vi.mock("./pointerGuard.ts", () => ({
  createPointerGuard: (_scene: Phaser.Scene, cancel: () => void) => {
    guard.cancel = cancel;
    return guard;
  },
}));
beforeEach(() => {
  vi.clearAllMocks();
  guard.allowed.mockReturnValue(true);
});

vi.mock("phaser", () => ({
  Input: {
    Events: {
      POINTER_DOWN: "down",
      POINTER_UP: "up",
      POINTER_UP_OUTSIDE: "outside",
      POINTER_MOVE: "move",
      POINTER_WHEEL: "wheel",
    },
  },
  Scale: { Events: { RESIZE: "resize" } },
  Scenes: { Events: { SHUTDOWN: "shutdown" } },
  Math: {
    Distance: {
      Between: (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, y2 - y1),
    },
  },
}));

const makePointer = () => ({
  isDown: false,
  wasCanceled: false,
  wasTouch: true,
  button: 0,
  buttons: 1,
  primaryDown: true,
  x: 10,
  y: 20,
  prevPosition: { x: 10, y: 20 },
  getDistance: () => 0,
});

function fixture() {
  const listeners = new Map<string, (...args: never[]) => void>();
  let hold: (() => void) | undefined;
  const pointer1 = makePointer();
  const pointer2 = makePointer();
  const pointer3 = makePointer();
  const camera = {
    zoom: 1,
    displayWidth: 500,
    displayHeight: 300,
    scrollX: 0,
    scrollY: 0,
    getWorldPoint: (x: number, y: number) => ({ x, y }),
    setZoom: vi.fn<(zoom: number) => void>(),
    setBounds: vi.fn<(x: number, y: number, width: number, height: number) => void>(),
    setScroll: vi.fn<(x: number, y: number) => void>(),
    clampX: (x: number) => x,
    clampY: (y: number) => y,
  };
  const scene = {
    cameras: { main: camera },
    input: {
      pointer1,
      pointer2,
      addPointer: vi.fn<() => void>(),
      on: (event: string, listener: (...args: never[]) => void) => listeners.set(event, listener),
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
    scale: { on: vi.fn<() => void>(), off: vi.fn<() => void>() },
    events: { once: vi.fn<() => void>() },
  };
  const onTap = vi.fn<(x: number, y: number) => void>();
  const onHold = vi.fn<(x: number, y: number) => void>();
  installCameraControl(scene as unknown as Phaser.Scene, {
    worldWidth: 1000,
    worldHeight: 1000,
    onTap,
    onHold,
  });
  const emit = (event: string, pointer: typeof pointer1) => {
    listeners.get(event)?.(pointer as never);
  };
  const down = (pointer = pointer1) => {
    pointer.isDown = true;
    emit("down", pointer);
  };
  const up = (pointer = pointer1, event = "up") => {
    pointer.isDown = false;
    emit(event, pointer);
  };
  return {
    pointer1,
    pointer2,
    pointer3,
    input: scene.input,
    camera,
    onTap,
    onHold,
    down,
    up,
    emit,
    hold: () => hold?.(),
  };
}

describe("жесты карты", () => {
  it("регистрирует дополнительные указатели Phaser", () => {
    const f = fixture();
    expect(f.input.addPointer).toHaveBeenCalledExactlyOnceWith(9);
  });

  it.each([1, 2])("не двигает и не выбирает карту кнопкой мыши %s", (button) => {
    const f = fixture();
    f.pointer1.wasTouch = false;
    f.pointer1.button = button;
    f.pointer1.buttons = button === 1 ? 4 : 2;
    f.pointer1.primaryDown = false;
    f.down();
    f.pointer1.x = 40;
    f.emit("move", f.pointer1);
    f.hold();
    f.up();
    expect(f.camera.setScroll).toHaveBeenCalledTimes(1);
    expect(f.onTap).not.toHaveBeenCalled();
    expect(f.onHold).not.toHaveBeenCalled();
  });

  it("три пальца не возобновляют отменённый жест до отпускания всех", () => {
    const f = fixture();
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.down(f.pointer3);
    f.up(f.pointer1);
    f.up(f.pointer2);
    f.up(f.pointer3);
    expect(f.onTap).not.toHaveBeenCalled();
    f.down();
    f.up();
    expect(f.onTap).toHaveBeenCalledOnce();
  });

  it("мышь вместе с касанием не превращаются в два выбора", () => {
    const f = fixture();
    f.pointer3.wasTouch = false;
    f.down(f.pointer3);
    f.down(f.pointer1);
    f.up(f.pointer1);
    f.up(f.pointer3);
    expect(f.onTap).not.toHaveBeenCalled();
    f.down();
    f.up();
    expect(f.onTap).toHaveBeenCalledOnce();
  });

  it("прерывание очищает удержание и щипок, затем новый жест работает", () => {
    const f = fixture();
    f.down(f.pointer1);
    f.down(f.pointer2);
    guard.cancel();
    f.hold();
    f.up(f.pointer1);
    f.up(f.pointer2);
    expect(f.onTap).not.toHaveBeenCalled();
    expect(f.onHold).not.toHaveBeenCalled();
    f.down();
    f.up();
    expect(f.onTap).toHaveBeenCalledOnce();
  });

  it("считает короткий жест на холсте выбором, но не отпускание без нажатия", () => {
    const f = fixture();
    f.up();
    expect(f.onTap).not.toHaveBeenCalled();
    f.down();
    f.up();
    expect(f.onTap).toHaveBeenCalledExactlyOnceWith(10, 20);
  });

  it("отпускание вне холста отменяет выбор и удержание, следующий жест работает", () => {
    const f = fixture();
    f.down();
    f.up(f.pointer1, "outside");
    f.hold();
    expect(f.onTap).not.toHaveBeenCalled();
    expect(f.onHold).not.toHaveBeenCalled();
    f.down();
    f.up();
    expect(f.onTap).toHaveBeenCalledExactlyOnceWith(10, 20);
  });

  it("отмена касания не выбирает клетку", () => {
    const f = fixture();
    f.down();
    f.pointer1.wasCanceled = true;
    f.up();
    expect(f.onTap).not.toHaveBeenCalled();
  });

  it("удержание не становится выбором при отпускании", () => {
    const f = fixture();
    f.down();
    f.hold();
    f.up();
    expect(f.onHold).toHaveBeenCalledExactlyOnceWith(10, 20);
    expect(f.onTap).not.toHaveBeenCalled();
  });

  it("перетаскивание двигает камеру, но не выбирает клетку", () => {
    const f = fixture();
    f.pointer1.getDistance = () => 30;
    f.pointer1.x = 40;
    f.down();
    f.emit("move", f.pointer1);
    f.up();
    expect(f.camera.setScroll).toHaveBeenLastCalledWith(-30, 0);
    expect(f.onTap).not.toHaveBeenCalled();
  });

  it("щипок меняет масштаб и не выбирает клетку", () => {
    const f = fixture();
    f.pointer2.x = 20;
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.emit("move", f.pointer2);
    f.pointer2.x = 30;
    f.emit("move", f.pointer2);
    expect(f.camera.setZoom).toHaveBeenLastCalledWith(1.5);
    f.up(f.pointer1);
    f.up(f.pointer2);
    expect(f.onTap).not.toHaveBeenCalled();
  });

  it("перекрытый палец отменяет щипок и продолжение жеста другим пальцем", () => {
    const f = fixture();
    f.pointer2.x = 20;
    f.down(f.pointer1);
    f.down(f.pointer2);
    guard.allowed.mockImplementation(
      (pointer) => pointer !== (f.pointer1 as unknown as Phaser.Input.Pointer),
    );
    f.emit("move", f.pointer2);
    f.pointer2.x = 30;
    f.emit("move", f.pointer2);
    expect(f.camera.setZoom).toHaveBeenCalledTimes(1);
    f.up(f.pointer1, "outside");
    f.pointer2.x = 40;
    f.emit("move", f.pointer2);
    expect(f.camera.setScroll).toHaveBeenCalledTimes(1);
    f.up(f.pointer2);
    expect(f.onTap).not.toHaveBeenCalled();
  });

  it("перекрытый палец отменяет движение второго, даже если первый сразу отпущен", () => {
    const f = fixture();
    f.down(f.pointer1);
    f.down(f.pointer2);
    guard.allowed.mockImplementation(
      (pointer) => pointer !== (f.pointer1 as unknown as Phaser.Input.Pointer),
    );
    f.up(f.pointer1);
    f.pointer2.x = 40;
    f.emit("move", f.pointer2);
    expect(f.camera.setScroll).toHaveBeenCalledTimes(1);
    f.up(f.pointer2);
    expect(f.onTap).not.toHaveBeenCalled();
  });

  it("два пальца не превращаются в выбор при отпускании, включая выход за холст", () => {
    const f = fixture();
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.up(f.pointer1, "outside");
    f.up(f.pointer2);
    expect(f.onTap).not.toHaveBeenCalled();
    f.down();
    f.up();
    expect(f.onTap).toHaveBeenCalledOnce();
  });
});
