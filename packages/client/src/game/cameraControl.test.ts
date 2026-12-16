import type * as Phaser from "phaser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fixture, guard } from "./cameraControlTestSupport.ts";

beforeEach(() => {
  vi.clearAllMocks();
  guard.allowed.mockReturnValue(true);
});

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
    f.onViewportChange.mockClear();
    f.pointer1.getDistance = () => 30;
    f.pointer1.x = 40;
    f.down();
    f.emit("move", f.pointer1);
    f.up();
    expect(f.camera.setScroll).toHaveBeenLastCalledWith(-30, 0);
    expect(f.onViewportChange).toHaveBeenCalled();
    expect(f.onTap).not.toHaveBeenCalled();
  });

  it("щипок меняет масштаб и не выбирает клетку", () => {
    const f = fixture();
    f.onViewportChange.mockClear();
    f.pointer2.x = 20;
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.emit("move", f.pointer2);
    f.pointer2.x = 30;
    f.emit("move", f.pointer2);
    expect(f.camera.setZoom).toHaveBeenLastCalledWith(1.5);
    expect(f.onViewportChange).toHaveBeenCalled();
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
