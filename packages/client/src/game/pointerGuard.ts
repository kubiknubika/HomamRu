import type * as Phaser from "phaser";

/**
 * TouchEvent сохраняет начальную цель даже после появления окна поверх холста.
 * Отменённый жест не восстанавливается, если окно закрыли до отпускания.
 */
export function createPointerGuard(scene: Phaser.Scene) {
  const canvas = scene.game.canvas;
  const document = canvas.ownerDocument;
  const active = new Map<Phaser.Input.Pointer, boolean>();
  const observer = new MutationObserver(() => {
    for (const pointer of active.keys()) allowed(pointer);
  });

  function allowed(pointer: Phaser.Input.Pointer): boolean {
    if (active.get(pointer) !== true) return false;
    const rect = canvas.getBoundingClientRect();
    const x = rect.left + pointer.x / scene.scale.displayScale.x;
    const y = rect.top + pointer.y / scene.scale.displayScale.y;
    if (document.elementFromPoint(x, y) !== canvas) active.set(pointer, false);
    return active.get(pointer) === true;
  }

  function begin(pointer: Phaser.Input.Pointer): void {
    active.set(pointer, true);
    if (active.size === 1) {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style", "hidden"],
      });
    }
    allowed(pointer);
  }

  function end(pointer: Phaser.Input.Pointer): void {
    active.delete(pointer);
    if (active.size === 0) observer.disconnect();
  }

  function destroy(): void {
    active.clear();
    observer.disconnect();
  }
  scene.events.once("shutdown", destroy);
  scene.events.once("destroy", destroy);
  return { begin, allowed, end };
}
