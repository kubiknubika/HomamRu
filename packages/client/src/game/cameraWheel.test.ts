import { beforeEach, describe, expect, it, vi } from "vitest";
import { fixture, guard } from "./cameraControlTestSupport.ts";

beforeEach(() => {
  vi.clearAllMocks();
  guard.allowed.mockReturnValue(true);
});

describe("колесо мыши и жесты карты", () => {
  it("колесо во время касания отменяет выбор и удержание, но следующий жест работает", () => {
    const f = fixture();
    f.down();
    f.wheel(100);
    expect(f.camera.setZoom).toHaveBeenCalledTimes(2);
    f.hold();
    f.up();
    expect(f.onHold).not.toHaveBeenCalled();
    expect(f.onTap).not.toHaveBeenCalled();
    f.down();
    f.up();
    expect(f.onTap).toHaveBeenCalledOnce();
    f.down();
    f.hold();
    f.up();
    expect(f.onHold).toHaveBeenCalledOnce();
  });

  it("короткое касание после колеса не выбирает клетку", () => {
    const f = fixture();
    f.down();
    f.wheel(-100);
    f.up();
    expect(f.onTap).not.toHaveBeenCalled();
    f.down();
    f.up();
    expect(f.onTap).toHaveBeenCalledOnce();
  });

  it("горизонтальное колесо не отменяет нажатие и обычное колесо работает без жеста", () => {
    const f = fixture();
    f.wheel(100);
    expect(f.camera.setZoom).toHaveBeenCalledTimes(2);
    f.down();
    f.wheel(0);
    f.up();
    expect(f.onTap).toHaveBeenCalledOnce();
  });

  it("колесо прерывает движение оставшихся пальцев до окончания щипка", () => {
    const f = fixture();
    f.pointer2.x = 20;
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.wheel(100);
    f.up(f.pointer1);
    f.pointer2.x = 40;
    f.emit("move", f.pointer2);
    expect(f.camera.setScroll).toHaveBeenCalledTimes(2); // начальная установка и колесо
    f.up(f.pointer2);
    expect(f.onTap).not.toHaveBeenCalled();
  });
});
