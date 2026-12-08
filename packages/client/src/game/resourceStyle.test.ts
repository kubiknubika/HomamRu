import { describe, expect, it, vi } from "vitest";
import {
  getResourceStyle,
  readResourceStyle,
  resourceStyleKey,
  resourceStylePath,
  setResourceStyle,
  subscribeResourceStyle,
} from "./resourceStyle.ts";

describe("набор ресурсов", () => {
  it("читает только известные стили и безопасно возвращается к исходному", () => {
    expect(readResourceStyle({ getItem: () => "fivem" })).toBe("fivem");
    expect(readResourceStyle({ getItem: () => "saint11" })).toBe("saint11");
    expect(readResourceStyle({ getItem: () => "horizons" })).toBe("horizons");
    expect(readResourceStyle({ getItem: () => "unknown" })).toBe("classic");
    expect(
      readResourceStyle({
        getItem: () => {
          throw new Error("storage");
        },
      }),
    ).toBe("classic");
  });
  it("сохраняет выбор и уведомляет подписчиков, не меняя состояние при ошибке", () => {
    const write = vi.fn<(key: string, value: string) => void>();
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: write });
    const listener = vi.fn<() => void>();
    const unsubscribe = subscribeResourceStyle(listener);
    expect(setResourceStyle("fivem")).toBe(true);
    expect(write).toHaveBeenCalledWith("homamru-resource-style", "fivem");
    expect(getResourceStyle()).toBe("fivem");
    expect(listener).toHaveBeenCalledTimes(1);
    write.mockImplementation(() => {
      throw new Error("storage");
    });
    expect(setResourceStyle("saint11")).toBe(false);
    expect(getResourceStyle()).toBe("fivem");
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    vi.unstubAllGlobals();
  });
  it("формирует безопасный ключ и относительный путь", () => {
    expect(resourceStylePath("classic", "gold")).toBeNull();
    expect(resourceStylePath("saint11", "gold")).toBe("resources/saint11/gold.png");
    expect(resourceStyleKey("fivem", "mercury")).toBe("resource-art:fivem:mercury");
  });
});
