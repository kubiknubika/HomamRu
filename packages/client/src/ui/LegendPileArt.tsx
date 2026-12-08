import { useState, useSyncExternalStore } from "react";
import type { Resource } from "@homamru/core";
import {
  getResourceStyle,
  resourceStylePath,
  subscribeResourceStyle,
} from "../game/resourceStyle.ts";
import type { ResourceStyle } from "../game/resourceStyle.ts";

declare const MAP_ASSETS: readonly string[];

/** Тот же порядок, что у кучки на карте: выбранный набор, затем собственный рисунок. */
export function legendPilePath(
  resource: Resource,
  style: ResourceStyle,
  available: readonly string[],
  failed: readonly string[] = [],
): string | undefined {
  const selected = resourceStylePath(style, resource);
  const candidates =
    selected === null ? [`piles/${resource}.png`] : [selected, `piles/${resource}.png`];
  return candidates.find((path) => available.includes(path) && !failed.includes(path));
}

/** Пример кучки ресурса с выбранным на устройстве стилем; без файла остаётся ромб. */
export function LegendPileArt({ resource }: { readonly resource: Resource }) {
  const style = useSyncExternalStore<ResourceStyle>(
    subscribeResourceStyle,
    getResourceStyle,
    () => "classic",
  );
  const [failed, setFailed] = useState<readonly string[]>([]);
  const available = typeof MAP_ASSETS === "undefined" ? [] : MAP_ASSETS;
  const image = legendPilePath(resource, style, available, failed);
  if (image === undefined) return null;
  return (
    <span className="legend-cell legend-art" aria-hidden="true">
      <img
        src={`${import.meta.env.BASE_URL}assets/${image}`}
        alt=""
        onError={() => setFailed((previous) => [...previous, image])}
      />
    </span>
  );
}
