/** Необязательные изображения карты. Список файлов создаётся при запуске Vite/сборке. */
import type { ObjectState } from "@homamru/core";
import type * as Phaser from "phaser";
import { resourceStyleKey } from "./resourceStyle.ts";
import type { ResourceStyle } from "./resourceStyle.ts";
import type { Resource } from "@homamru/core";

export type AssetGroup = "terrain" | "heroes" | "guards" | "towns" | "mines" | "piles";
declare const MAP_ASSETS: readonly string[];

export function assetKey(group: AssetGroup, id: string): string {
  return `map-art:${group}:${id}`;
}

export function objectAsset(object: ObjectState): string {
  switch (object.type) {
    case "pile":
      return assetKey("piles", object.resource);
    case "guard":
      return assetKey("guards", object.creature);
    case "town":
      return assetKey("towns", object.faction);
    case "mine":
      return assetKey("mines", object.kind);
  }
}

/** Только существующие при сборке файлы; имена вне соглашения игнорируются. */
export function assetEntries(paths: readonly string[]): readonly { key: string; url: string }[] {
  const entries: { key: string; url: string }[] = [];
  for (const path of paths) {
    const resource =
      /^resources\/(saint11|fivem|horizons)\/(gold|wood|ore|mercury|sulfur|crystal|gems)\.png$/.exec(
        path,
      );
    if (resource?.[1] !== undefined && resource[2] !== undefined) {
      entries.push({
        key: resourceStyleKey(resource[1] as ResourceStyle, resource[2] as Resource),
        url: `./assets/${path}`,
      });
      continue;
    }
    const match =
      /^(terrain|heroes|guards|towns|mines|piles)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.png$/.exec(path);
    if (match?.[1] !== undefined && match[2] !== undefined) {
      entries.push({ key: assetKey(match[1] as AssetGroup, match[2]), url: `./assets/${path}` });
    }
  }
  return entries;
}

export function preloadMapAssets(
  scene: Phaser.Scene,
  paths: readonly string[] = typeof MAP_ASSETS === "undefined" ? [] : MAP_ASSETS,
): void {
  for (const entry of assetEntries(paths)) {
    if (!scene.textures.exists(entry.key)) {
      scene.load.image(entry.key, entry.url);
    }
  }
}
