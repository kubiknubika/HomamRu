import type * as Phaser from "phaser";
import { vi } from "vitest";
import { installCameraControl } from "./cameraControl.ts";

const guard = vi.hoisted(() => ({
  cancel: () => {},
  begin: vi.fn<(pointer: Phaser.Input.Pointer) => void>(),
  allowed: vi.fn<(pointer: Phaser.Input.Pointer) => boolean>(),
  end: vi.fn<(pointer: Phaser.Input.Pointer) => void>(),
}));
export { guard };
vi.mock("./pointerGuard.ts", () => ({
  createPointerGuard: (_scene: Phaser.Scene, cancel: () => void) => {
    guard.cancel = cancel;
    return guard;
  },
}));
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

export function fixture() {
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
  camera.setZoom.mockImplementation((zoom) => {
    camera.zoom = zoom;
  });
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
  const onViewportChange = vi.fn<() => void>();
  installCameraControl(scene as unknown as Phaser.Scene, {
    worldWidth: 1000,
    worldHeight: 1000,
    onTap,
    onHold,
    onViewportChange,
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
    onViewportChange,
    down,
    up,
    emit,
    wheel: (dy: number) =>
      listeners.get("wheel")?.(pointer1 as never, undefined as never, 0 as never, dy as never),
    hold: () => hold?.(),
  };
}
