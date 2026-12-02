/** Необязательная земля боя и осады, обрезанная по геометрии поля. */
import { BATTLE_HEIGHT, BATTLE_WIDTH } from "@homamru/core";
import type { BattleState } from "@homamru/core";
import type * as Phaser from "phaser";
import { battleAssetKey } from "./battleAssets.ts";
import { cellCorners } from "./battleGeometry.ts";
import type { BattleLayout } from "./battleGeometry.ts";

export function createBattleGround(
  scene: Phaser.Scene,
  layout: BattleLayout,
  state: BattleState,
): Phaser.GameObjects.Image | undefined {
  const maskedKey = "battle-art:field:masked";
  if (scene.textures.exists(maskedKey)) scene.textures.remove(maskedKey);
  const key = battleAssetKey("field", state.siege === null ? "grass" : "siege");
  if (!scene.textures.exists(key)) return undefined;
  const source = scene.textures.get(key).getSourceImage();
  if (!(source instanceof HTMLImageElement || source instanceof HTMLCanvasElement))
    return undefined;
  const { x, y, cellWidth, radius } = layout;
  const width = cellWidth * (BATTLE_WIDTH + 0.5);
  const height = radius * ((BATTLE_HEIGHT - 1) * 1.5 + 2);
  // GeometryMask Phaser 4 работает только в Canvas; CanvasTexture подходит и для WebGL.
  const texture = scene.textures.createCanvas(maskedKey, Math.ceil(width), Math.ceil(height));
  if (texture === null) return undefined;
  const context = texture.getContext();
  context.beginPath();
  for (let row = 0; row < BATTLE_HEIGHT; row += 1) {
    for (let col = 0; col < BATTLE_WIDTH; col += 1) {
      const corners = cellCorners(layout, { col, row });
      for (const [index, corner] of corners.entries()) {
        if (index === 0) context.moveTo(corner.x - x, corner.y - y);
        else context.lineTo(corner.x - x, corner.y - y);
      }
      context.closePath();
    }
  }
  context.clip();
  context.drawImage(source, 0, 0, width, height);
  texture.refresh();
  return scene.add.image(x, y, maskedKey).setOrigin(0).setDepth(-1);
}
