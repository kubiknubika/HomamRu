/**
 * Заглушки (догма 14): всё, что видно на карте, рисуется кодом.
 * Необязательные картинки ищутся по идентификатору, заглушки остаются всегда.
 */
import type * as Phaser from "phaser";
import { TILE } from "./geometry.ts";
import { assetKey } from "./mapAssets.ts";
import { createGroundShadow } from "./mapShadow.ts";

export const BACKGROUND_COLOR = 0x14171c;

/** Цвета героев по номеру игрока. */
const PLAYER_COLORS = [0xc8372d, 0x2d6fc8, 0x258443, 0x8e4cc4] as const;
const HERO_OUTLINE_COLOR = 0xfff3d6;

/** Часть пути, которую герой пройдёт сегодня, и часть на следующие дни. */
export const PATH_TODAY_COLOR = 0xfff3a0;
export const PATH_LATER_COLOR = 0x9aa3b5;
export const UNREACHABLE_COLOR = 0xe2463c;

export function playerColor(player: number): number {
  return PLAYER_COLORS[player] ?? PLAYER_COLORS[0];
}

/** Заглушка героя: круг цвета игрока с буквой героя. */
export function createHeroStub(
  scene: Phaser.Scene,
  heroId: string,
  owner: number,
  kind: string,
): Phaser.GameObjects.Container {
  const key = assetKey("heroes", kind);
  const shadow = createGroundShadow(scene, TILE * 0.76, TILE * 0.21, playerColor(owner));
  if (scene.textures.exists(key)) {
    const image = scene.add.image(0, 0, key).setDisplaySize(TILE + 4, TILE + 4);
    const badge = scene.add
      .circle(TILE * 0.3, -TILE * 0.3, TILE * 0.16, playerColor(owner))
      .setStrokeStyle(2, HERO_OUTLINE_COLOR);
    const label = scene.add
      .text(TILE * 0.3, -TILE * 0.3, heroId, {
        fontFamily: "system-ui, sans-serif",
        fontSize: `${TILE * 0.22}px`,
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(0.5);
    return scene.add.container(0, 0, [shadow, image, badge, label]);
  }
  const circle = scene.add.circle(0, 0, TILE * 0.36, playerColor(owner));
  circle.setStrokeStyle(4, HERO_OUTLINE_COLOR);
  const letter = scene.add
    .text(0, 0, heroId, {
      fontFamily: "system-ui, sans-serif",
      fontSize: `${TILE * 0.42}px`,
      fontStyle: "bold",
      color: "#ffffff",
    })
    .setOrigin(0.5);
  return scene.add.container(0, 0, [shadow, circle, letter]);
}
