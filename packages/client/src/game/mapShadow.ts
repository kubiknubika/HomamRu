/** Небольшие слоистые тени отделяют спрайты карты от текстуры земли. */
import type * as Phaser from "phaser";
import { TILE } from "./geometry.ts";

const SHADOW_COLOR = 0x111713;

/** Широкая мягкая тень и плотный контактный слой дают спрайту опору на земле. */
export function createGroundShadow(
  scene: Phaser.Scene,
  width: number,
  height: number,
  glowColor?: number,
): Phaser.GameObjects.Container {
  const layers = [
    scene.add.ellipse(TILE * 0.055, TILE * 0.34, width * 1.32, height * 1.62, SHADOW_COLOR, 0.12),
    scene.add.ellipse(TILE * 0.025, TILE * 0.31, width * 1.02, height * 1.22, SHADOW_COLOR, 0.17),
    scene.add.ellipse(0, TILE * 0.29, width * 0.7, height * 0.78, SHADOW_COLOR, 0.25),
  ];
  if (glowColor !== undefined) {
    layers.push(scene.add.ellipse(0, TILE * 0.3, width * 0.76, height * 0.9, glowColor, 0.045));
  }
  return scene.add.container(0, 0, layers);
}
