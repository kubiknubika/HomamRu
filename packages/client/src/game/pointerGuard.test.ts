import type * as Phaser from "phaser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPointerGuard } from "./pointerGuard.ts";

afterEach(() => vi.unstubAllGlobals());

function fixture() {
  const touchListeners = new Map<string, EventListener>();
  const canvas = {
    getBoundingClientRect: () => ({ left: 10, top: 20 }),
    addEventListener: (name: string, listener: EventListener) => touchListeners.set(name, listener),
    removeEventListener: (name: string, listener: EventListener) => {
      if (touchListeners.get(name) === listener) touchListeners.delete(name);
    },
  };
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
  const scaleEvents = new Map<string, () => void>();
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
    scale: {
      displayScale: { x: 2, y: 4 },
      on: (name: string, callback: () => void) => scaleEvents.set(name, callback),
      off: (name: string) => scaleEvents.delete(name),
    },
    events: {
      once: (event: string, callback: () => void) => listeners.set(event, callback),
      off: (event: string) => listeners.delete(event),
    },
  };
  point.mockReturnValue(scene.game.canvas);
  const guard = createPointerGuard(scene as unknown as Phaser.Scene, canceled);
  const pointer = { x: 100, y: 80, wasTouch: true, identifier: 42 } as Phaser.Input.Pointer;
  return {
    guard,
    point,
    canvas: scene.game.canvas,
    pointer,
    observe,
    disconnect,
    listeners,
    gameEvents,
    scaleEvents,
    resetPointers,
    canceled,
    input: scene.input,
    touchListeners,
    move: (...touches: { identifier: number; clientX: number; clientY: number }[]) => {
      touchListeners.get("touchmove")?.({ changedTouches: touches } as unknown as Event);
    },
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

  it("фиксирует уход пальца под интерфейс по нативным координатам", () => {
    const f = fixture();
    f.guard.begin(f.pointer);
    f.point.mockImplementation((x) => (x === 70 ? {} : f.canvas));
    f.move({ identifier: 42, clientX: 70, clientY: 40 });
    f.move({ identifier: 42, clientX: 60, clientY: 40 });
    expect(f.guard.allowed(f.pointer)).toBe(false);
    f.guard.end(f.pointer);
    f.guard.begin(f.pointer);
    expect(f.guard.allowed(f.pointer)).toBe(true);
  });

  it("учитывает идентификатор пальца и отключает обработчик после последнего жеста", () => {
    const f = fixture();
    const second = { x: 10, y: 10, wasTouch: true, identifier: 8 } as Phaser.Input.Pointer;
    f.guard.begin(f.pointer);
    f.guard.begin(second);
    f.point.mockImplementation((x) => (x === 70 ? {} : f.canvas));
    f.move({ identifier: 99, clientX: 70, clientY: 40 });
    expect(f.guard.allowed(f.pointer)).toBe(true);
    f.move({ identifier: 8, clientX: 70, clientY: 40 });
    expect(f.guard.allowed(second)).toBe(false);
    expect(f.guard.allowed(f.pointer)).toBe(true);
    f.guard.end(second);
    expect(f.touchListeners.has("touchmove")).toBe(true);
    f.guard.end(f.pointer);
    expect(f.touchListeners.has("touchmove")).toBe(false);
  });

  it("движение по холсту и другие пальцы не отменяют жест", () => {
    const f = fixture();
    f.guard.begin(f.pointer);
    f.move(
      { identifier: 42, clientX: 80, clientY: 90 },
      { identifier: 99, clientX: 900, clientY: 900 },
    );
    expect(f.guard.allowed(f.pointer)).toBe(true);
    expect(f.point).toHaveBeenCalledWith(80, 90);
  });

  it("уход мыши с холста отменяет её, но не другой палец", () => {
    const f = fixture();
    const mouse = { x: 20, y: 20, wasTouch: false } as Phaser.Input.Pointer;
    f.guard.begin(f.pointer);
    f.guard.begin(mouse);
    f.touchListeners.get("mouseout")?.({} as Event);
    expect(f.guard.allowed(mouse)).toBe(false);
    expect(f.guard.allowed(f.pointer)).toBe(true);
    f.guard.end(mouse);
    f.guard.end(f.pointer);
    expect(f.touchListeners.has("mouseout")).toBe(false);
  });

  it("удаляет обработчик движения при потере фокуса и уничтожении", () => {
    const f = fixture();
    f.guard.begin(f.pointer);
    f.gameEvents.get("blur")?.();
    expect(f.touchListeners.has("touchmove")).toBe(false);
    expect(f.touchListeners.has("mouseout")).toBe(false);
    f.guard.begin(f.pointer);
    f.listeners.get("destroy")?.();
    expect(f.touchListeners.has("touchmove")).toBe(false);
    expect(f.touchListeners.has("mouseout")).toBe(false);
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

  it("смена размера отменяет активный жест, но не сбрасывает пустую сцену", () => {
    const f = fixture();
    f.scaleEvents.get("resize")?.();
    expect(f.resetPointers).not.toHaveBeenCalled();
    f.guard.begin(f.pointer);
    f.scaleEvents.get("resize")?.();
    expect(f.guard.allowed(f.pointer)).toBe(false);
    expect(f.resetPointers).toHaveBeenCalledOnce();
    expect(f.canceled).toHaveBeenCalledOnce();
    f.guard.begin(f.pointer);
    expect(f.guard.allowed(f.pointer)).toBe(true);
  });

  it("подписка на размер убирается при завершении сцены", () => {
    const f = fixture();
    f.listeners.get("shutdown")?.();
    expect(f.scaleEvents.has("resize")).toBe(false);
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
