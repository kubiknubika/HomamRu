/** Необязательные изображения боя: только файлы, существующие при сборке. */
import type * as Phaser from "phaser";

declare const BATTLE_ASSETS: readonly string[];

type Group = "units" | "field";

export function battleAssetKey(group: Group, id: string): string {
  return `battle-art:${group}:${id}`;
}

export function battleAssetEntries(
  paths: readonly string[],
): readonly { key: string; url: string }[] {
  return paths.flatMap((path) => {
    const match = /^(units|field)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.png$/.exec(path);
    if (match?.[1] === undefined || match[2] === undefined) return [];
    return [{ key: battleAssetKey(match[1] as Group, match[2]), url: `./assets/battle/${path}` }];
  });
}

/** Только имеющийся PNG с безопасным точным ID; используется в интерфейсе боя. */
function battleImage(group: Group, id: string, paths: readonly string[]): string | undefined {
  const path = `${group}/${id}.png`;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !paths.includes(path)) return undefined;
  return `${import.meta.env.BASE_URL}assets/battle/${path}`;
}

/** Портрет в очереди: только известный файл, без запросов к отсутствующим ассетам. */
export function battleUnitImage(
  id: string,
  paths: readonly string[] = typeof BATTLE_ASSETS === "undefined" ? [] : BATTLE_ASSETS,
): string | undefined {
  return battleImage("units", id, paths);
}

/** Образец наглядной справки: использует те же файлы, что поле боя. */
export function battleFieldImage(
  id: string,
  paths: readonly string[] = typeof BATTLE_ASSETS === "undefined" ? [] : BATTLE_ASSETS,
): string | undefined {
  return battleImage("field", id, paths);
}

export function preloadBattleAssets(
  scene: Phaser.Scene,
  paths: readonly string[] = typeof BATTLE_ASSETS === "undefined" ? [] : BATTLE_ASSETS,
): void {
  for (const entry of battleAssetEntries(paths)) {
    if (!scene.textures.exists(entry.key)) scene.load.image(entry.key, entry.url);
  }
}
