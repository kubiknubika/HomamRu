/** Небольшие слоистые тени отделяют спрайты карты от текстуры земли. */
import type * as Phaser from "phaser";
import { TILE } from "./geometry.ts";

const SHADOW_COLOR = 0x111713;

/** Три тёмных овала дают мягкий край; заданный цвет добавляет приглушённый отблеск. */
export function createGroundShadow(
  scene: Phaser.Scene,
  width: number,
  height: number,
  glowColor?: number,
): Phaser.GameObjects.Container {
  const layers = [
    scene.add.ellipse(TILE * 0.04, TILE * 0.33, width * 1.26, height * 1.55, SHADOW_COLOR, 0.09),
    scene.add.ellipse(TILE * 0.025, TILE * 0.31, width * 0.96, height * 1.2, SHADOW_COLOR, 0.14),
    scene.add.ellipse(0, TILE * 0.29, width * 0.68, height * 0.78, SHADOW_COLOR, 0.22),
  ];
  if (glowColor !== undefined) {
    layers.push(scene.add.ellipse(0, TILE * 0.3, width * 0.92, height, glowColor, 0.1));
  }
  return scene.add.container(0, 0, layers);
}
