import { describe, expect, it, vi } from "vitest";
import { markerTargets, syncHeroMarker } from "./heroMarker.ts";

describe("подсветка героя", () => {
  it("следует за активным героем и скрывается, когда его нет", () => {
    const marker = {
      setVisible: vi.fn<(value: boolean) => void>(),
      setPosition: vi.fn<(x: number, y: number) => void>(),
    };
    expect(syncHeroMarker(marker, { id: "hero", x: 1, y: 2 })).toBe("hero");
    expect(marker.setPosition).toHaveBeenLastCalledWith(96, 160);
    expect(marker.setVisible).toHaveBeenLastCalledWith(true);
    expect(syncHeroMarker(marker, undefined)).toBeUndefined();
    expect(marker.setVisible).toHaveBeenLastCalledWith(false);
    expect(syncHeroMarker(marker, { id: "new", x: 3, y: 4 })).toBe("new");
    expect(marker.setPosition).toHaveBeenLastCalledWith(224, 288);
    expect(marker.setVisible).toHaveBeenLastCalledWith(true);
    expect(syncHeroMarker(undefined, undefined)).toBeUndefined();
  });
  it("анимируется с выбранным героем, но не с соперником", () => {
    const hero = { name: "герой" },
      marker = { name: "рамка" };
    expect(markerTargets(hero, marker, "a", "a")).toEqual([hero, marker]);
    expect(markerTargets(hero, marker, "a", "b")).toEqual([hero]);
    expect(markerTargets(hero, marker, undefined, undefined)).toEqual([hero]);
    expect(markerTargets(hero, undefined, "a", "a")).toEqual([hero]);
  });
});
