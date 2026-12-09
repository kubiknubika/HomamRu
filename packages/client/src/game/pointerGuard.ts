import type * as Phaser from "phaser";

/**
 * TouchEvent сохраняет начальную цель даже после появления окна поверх холста.
 * Отменённый жест не восстанавливается, если окно закрыли до отпускания.
 */
export function createPointerGuard(scene: Phaser.Scene, onCancel: () => void) {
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

  // Phaser не обновляет Pointer, когда палец ушёл с холста. Проверяем
  // фактические координаты, не отменяя нативное событие и ввод Phaser.
  function onTouchMove(event: TouchEvent): void {
    for (const touch of Array.from(event.changedTouches)) {
      for (const pointer of active.keys()) {
        if (
          pointer.wasTouch &&
          pointer.identifier === touch.identifier &&
          document.elementFromPoint(touch.clientX, touch.clientY) !== canvas
        ) {
          active.set(pointer, false);
        }
      }
    }
  }

  function onMouseOut(): void {
    for (const pointer of active.keys()) {
      if (!pointer.wasTouch) active.set(pointer, false);
    }
  }

  function stopWatching(): void {
    observer.disconnect();
    canvas.removeEventListener("touchmove", onTouchMove, true);
    canvas.removeEventListener("mouseout", onMouseOut);
  }

  function begin(pointer: Phaser.Input.Pointer): void {
    active.set(pointer, true);
    if (active.size === 1) {
      canvas.addEventListener("touchmove", onTouchMove, { capture: true, passive: true });
      canvas.addEventListener("mouseout", onMouseOut);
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
    if (active.size === 0) stopWatching();
  }

  function cancel(): void {
    active.clear();
    stopWatching();
    // Phaser не сбрасывает указатели при потере фокуса. Без этого палец,
    // отпущенный вне окна, остаётся зажатым и портит следующие жесты.
    // При уничтожении игры менеджер ввода сцены может уже быть уничтожен.
    if (scene.input.manager !== null) scene.input.resetPointers();
    onCancel();
  }

  function onResize(): void {
    if (active.size > 0) cancel();
  }

  function destroy(): void {
    if (active.size > 0) cancel();
    else stopWatching();
    scene.game.events.off("blur", cancel);
    scene.game.events.off("hidden", cancel);
    scene.scale.off("resize", onResize);
    scene.events.off("shutdown", destroy);
    scene.events.off("destroy", destroy);
  }
  scene.game.events.on("blur", cancel);
  scene.game.events.on("hidden", cancel);
  scene.scale.on("resize", onResize);
  scene.events.once("shutdown", destroy);
  scene.events.once("destroy", destroy);
  return { begin, allowed, end };
}
