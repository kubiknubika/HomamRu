import type * as Phaser from "phaser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPointerGuard } from "./pointerGuard.ts";

afterEach(() => vi.unstubAllGlobals());

function fixture() {
  const canvas = { getBoundingClientRect: () => ({ left: 10, top: 20 }) };
  const point = vi.fn<(x: number, y: number) => unknown>(() => canvas);
  const document = { body: {}, elementFromPoint: point };
  const observe = vi.fn<() => void>();
  const disconnect = vi.fn<() => void>();
  let changed: (() => void) | undefined;
  class Observer {
    constructor(callback: () => void) {
      changed = callback;
    }
    observe = observe;
    disconnect = disconnect;
  }
  vi.stubGlobal("MutationObserver", Observer);
  const listeners = new Map<string, () => void>();
  const scene = {
    game: { canvas: { ...canvas, ownerDocument: document } },
    scale: { displayScale: { x: 2, y: 4 } },
    events: { once: (event: string, callback: () => void) => listeners.set(event, callback) },
  };
  point.mockReturnValue(scene.game.canvas);
  const guard = createPointerGuard(scene as unknown as Phaser.Scene);
  const pointer = { x: 100, y: 80 } as Phaser.Input.Pointer;
  return {
    guard,
    point,
    canvas: scene.game.canvas,
    pointer,
    observe,
    disconnect,
    listeners,
    changed: () => changed?.(),
  };
}

describe("защита касаний под HTML", () => {
  it("учитывает положение и масштаб холста и не восстанавливает прерванный жест", () => {
    const f = fixture();
    expect(f.guard.allowed(f.pointer)).toBe(false);
    f.guard.begin(f.pointer);
    expect(f.point).toHaveBeenLastCalledWith(60, 40);
    expect(f.guard.allowed(f.pointer)).toBe(true);
    f.point.mockReturnValue({});
    f.changed();
    f.point.mockReturnValue(f.canvas);
    expect(f.guard.allowed(f.pointer)).toBe(false);
    f.guard.end(f.pointer);
    f.guard.begin(f.pointer);
    expect(f.guard.allowed(f.pointer)).toBe(true);
  });

  it("следит только за активными жестами и освобождает наблюдатель при уничтожении", () => {
    const f = fixture();
    const second = { x: 10, y: 10 } as Phaser.Input.Pointer;
    f.guard.begin(f.pointer);
    f.guard.begin(second);
    expect(f.observe).toHaveBeenCalledOnce();
    f.guard.end(f.pointer);
    expect(f.disconnect).not.toHaveBeenCalled();
    f.listeners.get("destroy")?.();
    expect(f.disconnect).toHaveBeenCalledOnce();
    expect(f.guard.allowed(second)).toBe(false);
  });

  it("завершение последнего касания отключает наблюдатель", () => {
    const f = fixture();
    f.guard.begin(f.pointer);
    f.guard.end(f.pointer);
    expect(f.disconnect).toHaveBeenCalledOnce();
    expect(f.guard.allowed(f.pointer)).toBe(false);
  });
});
