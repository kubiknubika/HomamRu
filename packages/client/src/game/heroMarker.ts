import { cellCenter } from "./geometry.ts";

/** Минимальный интерфейс подсветки: она не принимает касания. */
interface Marker {
  setVisible(visible: boolean): unknown;
  setPosition(x: number, y: number): unknown;
}

export function syncHeroMarker(
  marker: Marker | undefined,
  hero: { id: string; x: number; y: number } | undefined,
): string | undefined {
  if (hero === undefined) marker?.setVisible(false);
  else {
    const center = cellCenter(hero);
    marker?.setPosition(center.x, center.y);
    marker?.setVisible(true);
  }
  return hero?.id;
}

/** Второй объект получает тот же tween, только когда движется отображаемый герой. */
export function markerTargets<T>(
  stub: T,
  marker: T | undefined,
  markerHeroId: string | undefined,
  movingHeroId: string | undefined,
): T[] {
  return marker !== undefined && markerHeroId !== undefined && markerHeroId === movingHeroId
    ? [stub, marker]
    : [stub];
}
