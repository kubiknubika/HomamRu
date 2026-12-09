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
  const gameEvents = new Map<string, () => void>();
  const resetPointers = vi.fn<() => void>();
  const canceled = vi.fn<() => void>();
  const scene = {
    game: {
      canvas: { ...canvas, ownerDocument: document },
      events: {
        on: (name: string, callback: () => void) => gameEvents.set(name, callback),
        off: (name: string) => gameEvents.delete(name),
      },
    },
    input: { resetPointers, manager: {} as object | null },
    scale: { displayScale: { x: 2, y: 4 } },
    events: {
      once: (event: string, callback: () => void) => listeners.set(event, callback),
      off: (event: string) => listeners.delete(event),
    },
  };
  point.mockReturnValue(scene.game.canvas);
  const guard = createPointerGuard(scene as unknown as Phaser.Scene, canceled);
  const pointer = { x: 100, y: 80 } as Phaser.Input.Pointer;
  return {
    guard,
    point,
    canvas: scene.game.canvas,
    pointer,
    observe,
    disconnect,
    listeners,
    gameEvents,
    resetPointers,
    canceled,
    input: scene.input,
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

  it.each(["blur", "hidden"])("%s отменяет начатые жесты и позволяет новый", (event) => {
    const f = fixture();
    f.guard.begin(f.pointer);
    f.gameEvents.get(event)?.();
    expect(f.guard.allowed(f.pointer)).toBe(false);
    expect(f.disconnect).toHaveBeenCalledOnce();
    expect(f.resetPointers).toHaveBeenCalledOnce();
    expect(f.canceled).toHaveBeenCalledOnce();
    f.gameEvents.get("hidden")?.();
    expect(f.canceled).toHaveBeenCalledTimes(2);
    f.guard.begin(f.pointer);
    expect(f.guard.allowed(f.pointer)).toBe(true);
  });

  it("после уничтожения сцены события игры больше не обрабатываются", () => {
    const f = fixture();
    f.guard.begin(f.pointer);
    f.listeners.get("destroy")?.();
    expect(f.gameEvents.has("blur")).toBe(false);
    expect(f.gameEvents.has("hidden")).toBe(false);
    f.gameEvents.get("blur")?.();
    expect(f.resetPointers).toHaveBeenCalledOnce();
    expect(f.canceled).toHaveBeenCalledOnce();
  });

  it("уничтожение после ввода Phaser не обращается к уничтоженному менеджеру", () => {
    const f = fixture();
    f.guard.begin(f.pointer);
    f.input.manager = null;
    f.listeners.get("destroy")?.();
    expect(f.canceled).toHaveBeenCalledOnce();
    expect(f.resetPointers).not.toHaveBeenCalled();
    expect(f.gameEvents.size).toBe(0);
  });

  it("завершение последнего касания отключает наблюдатель", () => {
    const f = fixture();
    f.guard.begin(f.pointer);
    f.guard.end(f.pointer);
    expect(f.disconnect).toHaveBeenCalledOnce();
    expect(f.guard.allowed(f.pointer)).toBe(false);
  });
});
