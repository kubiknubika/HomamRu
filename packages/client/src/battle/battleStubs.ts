/**
 * Заглушки боя (догма 14): поле и отряды рисуются кодом.
 * При наличии картинки она выбирается по точному идентификатору существа.
 */
import type { StackState } from "@homamru/core";
import type * as Phaser from "phaser";
import { battleAssetKey } from "./battleAssets.ts";

export const FIELD_LINE_COLOR = 0x23361a;

/** Цвета клеток поля по их виду (см. battleSiege.ts). Треснувший участок — стена с прочностью 1. */
export const CELL_LOOK_COLORS = {
  field: 0x4f7a3a,
  obstacle: 0x2b2f36,
  forceField: 0x8fd3e8,
  fireWall: 0xd9541e,
  quicksand: 0xc9b26b,
  mine: 0x5a2d2d,
  wall: 0x6f7178,
  segment: 0x9a9ca3,
  cracked: 0xb9a184,
  gate: 0x7a5230,
  gateOpen: 0xb89468,
  moat: 0x2f5d8a,
} as const;

/** Башня: тёмный квадрат с зубцом цвета обороняющегося. */
export const TOWER_COLOR = 0x3b3d44;
export const TOWER_FLAG_COLOR = 0x2d6fc8;
export const PROJECTILE_COLOR = 0x1c1c1c;

/** Цвет и прозрачность подсветки клеток (см. battleHighlights.ts). */
export const CELL_MARK_STYLES = {
  reach: { color: 0xfff3a0, alpha: 0.28, outlineAlpha: 0.66 },
  otherReach: { color: 0x3aa0ff, alpha: 0.45, outlineAlpha: 0.82 },
  overlap: { color: 0xb04ad8, alpha: 0.6, outlineAlpha: 0.96 },
  /** Клетки пути к выбранной клетке. */
  path: { color: 0xffffff, alpha: 0.3, outlineAlpha: 0.72 },
  moveChoice: { color: 0xffffff, alpha: 0.55, outlineAlpha: 0.94 },
  attackCell: { color: 0xe2463c, alpha: 0.55, outlineAlpha: 0.94 },
  attackChoice: { color: 0xff9a1f, alpha: 0.9, outlineAlpha: 1 },
  spellArea: { color: 0xe2463c, alpha: 0.4, outlineAlpha: 0.84 },
} as const;

/** Цвет и толщина обводки отрядов. */
export const RING_MARK_STYLES = {
  active: { color: 0xfff3d6, width: 3 },
  attackable: { color: 0xe2463c, width: 2 },
  target: { color: 0xff9a1f, width: 4 },
  inspected: { color: 0x3aa0ff, width: 3 },
  spellEnemy: { color: 0xe2463c, width: 3 },
  spellAlly: { color: 0x3fbf5a, width: 3 },
  spellOwn: { color: 0xffd21f, width: 4 },
} as const;

/** Цвета заклинаний: полезное и вредное — метки на отрядах и вспышка при колдовстве. */
export const SPELL_GOOD_COLOR = 0x3fbf5a;
export const SPELL_BAD_COLOR = 0xe2463c;

/** Цвета сторон: нападающий и обороняющийся. */
const SIDE_COLORS = [0xc8372d, 0x2d6fc8] as const;

const FONT = "system-ui, sans-serif";

export interface StackStub {
  readonly container: Phaser.GameObjects.Container;
  readonly count: Phaser.GameObjects.Text;
  readonly side: 0 | 1;
  /** Метки заклинаний на отряде: полезного и вредного. */
  readonly good: Phaser.GameObjects.Arc;
  readonly bad: Phaser.GameObjects.Arc;
}

/**
 * Заглушка отряда: круг цвета стороны с буквой существа и числом существ под ним;
 * у стрелка — жёлтый треугольник.
 */
export function createStackStub(scene: Phaser.Scene, stack: StackState, size: number): StackStub {
  const key = battleAssetKey("units", stack.creature.id);
  const illustrated = scene.textures.exists(key);
  // Два низкоконтрастных овала остаются в контейнере и следуют за отрядом.
  const shadows = [
    scene.add.ellipse(0, size * 0.18, size * 0.94, size * 0.26, 0x080d09, 0.14),
    scene.add.ellipse(0, size * 0.18, size * 0.66, size * 0.15, 0x080d09, 0.1),
  ];
  const circle = scene.add.circle(0, -size * 0.1, size * 0.36, SIDE_COLORS[stack.side]);
  circle.setStrokeStyle(2, 0xe2ce99, 0.82);
  const letter = scene.add
    .text(0, -size * 0.1, stack.creature.name.slice(0, 1), {
      fontFamily: FONT,
      fontSize: `${Math.round(size * 0.4)}px`,
      fontStyle: "bold",
      color: "#ffffff",
    })
    .setOrigin(0.5);
  const count = scene.add
    .text(0, size * 0.3, `${stack.side + 1}: ${stack.count}`, {
      fontFamily: FONT,
      fontSize: `${Math.max(11, Math.round(size * 0.3))}px`,
      fontStyle: "bold",
      color: "#ffffff",
      stroke: "#10140f",
      strokeThickness: 2,
      shadow: { offsetX: 0, offsetY: 1, color: "#080b09", blur: 2, fill: true },
      backgroundColor: stack.side === 0 ? "#74231e" : "#193f79",
      padding: { x: 3, y: 0 },
    })
    .setOrigin(0.5);
  const parts: Phaser.GameObjects.GameObject[] = [...shadows, circle];
  if (illustrated) {
    const image = scene.add.image(0, -size * 0.1, key).setDisplaySize(size * 1.15, size * 1.15);
    image.setFlipX(stack.side === 1);
    parts.push(image);
  } else {
    parts.push(letter);
  }
  // Убираем неиспользуемый текст из списка отображения Phaser.
  if (illustrated) letter.destroy();
  parts.push(count);
  if (stack.creature.shots > 0) {
    // Стрелок помечен жёлтым треугольником-«наконечником» справа сверху.
    const tip = size * 0.16;
    const mark = scene.add.triangle(
      size * 0.3,
      -size * 0.38,
      0,
      0,
      tip * 2,
      tip,
      0,
      tip * 2,
      0xffd23f,
    );
    mark.setStrokeStyle(1.75, 0x17130b, 0.96);
    parts.push(mark);
  }
  // Метки заклинаний слева сверху: зелёная — полезное, красная — вредное.
  const dot = size * 0.09;
  const good = scene.add.circle(-size * 0.34, -size * 0.4, dot, SPELL_GOOD_COLOR);
  const bad = scene.add.circle(-size * 0.34 + dot * 2.4, -size * 0.4, dot, SPELL_BAD_COLOR);
  for (const mark of [good, bad]) {
    mark.setStrokeStyle(1.5, 0xf0dfb1, 0.88).setVisible(false);
  }
  parts.push(good, bad);
  return { container: scene.add.container(0, 0, parts), count, side: stack.side, good, bad };
}

/** Всплывающее число урона над целью. */
export function createDamageText(scene: Phaser.Scene, text: string, size: number) {
  return scene.add
    .text(0, 0, text, {
      fontFamily: FONT,
      fontSize: `${Math.max(14, Math.round(size * 0.45))}px`,
      fontStyle: "bold",
      color: "#fff0bf",
      stroke: "#22150c",
      strokeThickness: 4,
      shadow: { offsetX: 0, offsetY: 2, color: "#100a06", blur: 3, stroke: true, fill: true },
    })
    .setOrigin(0.5);
}
