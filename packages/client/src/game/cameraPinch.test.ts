import { beforeEach, describe, expect, it, vi } from "vitest";
import { fixture, guard } from "./cameraControlTestSupport.ts";

beforeEach(() => {
  vi.clearAllMocks();
  guard.allowed.mockReturnValue(true);
});

describe("щипок карты", () => {
  it("первое движение второго пальца меняет масштаб относительно начальной дистанции", () => {
    const f = fixture();
    f.pointer2.x = 20;
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.pointer2.x = 25;
    f.emit("move", f.pointer2);
    expect(f.camera.setZoom).toHaveBeenLastCalledWith(1.5);
    f.up(f.pointer2);
    f.up(f.pointer1);
    expect(f.onTap).not.toHaveBeenCalled();
  });

  it("новый второй палец начинает отсчёт щипка с текущего расстояния", () => {
    const f = fixture();
    f.pointer2.x = 20;
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.up(f.pointer2);
    f.pointer3.x = 30;
    f.down(f.pointer3);
    f.pointer3.x = 20;
    f.emit("move", f.pointer3);
    expect(f.camera.setZoom).toHaveBeenLastCalledWith(0.5);
  });

  it("последующие движения используют предыдущую дистанцию и ограничивают масштаб", () => {
    const f = fixture();
    f.pointer2.x = 20;
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.pointer2.x = 22;
    f.emit("move", f.pointer2);
    expect(f.camera.zoom).toBeCloseTo(1.2);
    f.pointer2.x = 24;
    f.emit("move", f.pointer2);
    expect(f.camera.zoom).toBeCloseTo(1.4);
    f.pointer2.x = 60;
    f.emit("move", f.pointer2);
    expect(f.camera.zoom).toBe(1.5);
    f.pointer2.x = 11;
    f.emit("move", f.pointer2);
    expect(f.camera.zoom).toBe(0.375);
  });

  it("совпадающие пальцы не создают бесконечный масштаб", () => {
    const f = fixture();
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.pointer2.x = 20;
    f.emit("move", f.pointer2);
    expect(f.camera.setZoom).toHaveBeenCalledTimes(1);
    f.pointer2.x = 15;
    f.emit("move", f.pointer2);
    expect(f.camera.zoom).toBe(0.5);
  });

  it("сведение пальцев в одну точку достигает минимального масштаба без деления на ноль", () => {
    const f = fixture();
    f.pointer2.x = 20;
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.pointer2.x = 10;
    f.emit("move", f.pointer2);
    expect(f.camera.zoom).toBe(0.375);
    f.pointer2.x = 20;
    f.emit("move", f.pointer2);
    expect(f.camera.zoom).toBe(0.375);
    f.pointer2.x = 30;
    f.emit("move", f.pointer2);
    expect(f.camera.zoom).toBe(0.75);
    f.up(f.pointer2);
    f.up(f.pointer1);
    expect(f.onTap).not.toHaveBeenCalled();
  });

  it("после щипка оставшийся палец перемещает камеру без выбора клетки", () => {
    const f = fixture();
    f.pointer2.x = 20;
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.pointer2.x = 25;
    f.emit("move", f.pointer2);
    expect(f.camera.zoom).toBe(1.5);
    f.up(f.pointer2);
    f.pointer1.x = 30;
    f.emit("move", f.pointer1);
    expect(f.camera.setScroll).toHaveBeenLastCalledWith(-20 / 1.5, 0);
    f.up(f.pointer1);
    expect(f.onTap).not.toHaveBeenCalled();
    f.down();
    f.up();
    expect(f.onTap).toHaveBeenCalledOnce();
  });

  it("третий палец отменяет щипок даже после его отпускания", () => {
    const f = fixture();
    f.pointer2.x = 20;
    f.pointer3.x = 30;
    f.down(f.pointer1);
    f.down(f.pointer2);
    f.down(f.pointer3);
    f.up(f.pointer3);
    f.pointer2.x = 25;
    f.emit("move", f.pointer2);
    expect(f.camera.setZoom).toHaveBeenCalledTimes(1);
    f.up(f.pointer1);
    f.up(f.pointer2);
    expect(f.onTap).not.toHaveBeenCalled();
    f.down(f.pointer1);
    f.up(f.pointer1);
    expect(f.onTap).toHaveBeenCalledOnce();
  });
});
