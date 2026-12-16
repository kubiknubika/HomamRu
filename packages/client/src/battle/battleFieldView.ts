/** Рисование поля боя: клетки, препятствия, магия и укрепления. Вынесено из сцены. */
import { BATTLE_HEIGHT, BATTLE_WIDTH, GATE_INNER } from "@homamru/core";
import type { BattleState, Cell } from "@homamru/core";
import type * as Phaser from "phaser";
import { battleAssetKey } from "./battleAssets.ts";
import { tracePath } from "./battleEffects.ts";
import { cellCenter, cellCorners } from "./battleGeometry.ts";
import type { BattleLayout } from "./battleGeometry.ts";
import { cellLook, towerMarks } from "./battleSiege.ts";
import type { CellLook } from "./battleSiege.ts";
import {
  CELL_LOOK_COLORS,
  FIELD_LINE_COLOR,
  TOWER_COLOR,
  TOWER_FLAG_COLOR,
} from "./battleStubs.ts";

/** Целая и вечная стена используют один рисунок; треснувшая — только свой. */
export function wallArtKey(look: CellLook): string | undefined {
  if (look === "wall" || look === "segment") return battleAssetKey("field", "wall");
  if (look === "cracked") return battleAssetKey("field", "wall-cracked");
  return undefined;
}

/** У ворот две клетки, но рисунок только один — на створе. */
export function gateArtKey(look: CellLook, cell: Cell): string | undefined {
  if (cell.col !== GATE_INNER.col || cell.row !== GATE_INNER.row) return undefined;
  if (look === "gate") return battleAssetKey("field", "gate");
  if (look === "gateOpen") return battleAssetKey("field", "gate-open");
  return undefined;
}

/** Только уже видимый вид клетки определяет рисунок: скрытые ловушки не раскрываются. */
export function fieldArtKey(look: CellLook): string | undefined {
  switch (look) {
    case "obstacle":
    case "quicksand":
    case "mine":
      return battleAssetKey("field", look);
    case "forceField":
      return battleAssetKey("field", "force-field");
    case "fireWall":
      return battleAssetKey("field", "fire-wall");
    default:
      return undefined;
  }
}

function fieldTintAlpha(col: number, row: number): number {
  const variant = (col * 17 + row * 31 + col * row * 7) % 7;
  return 0.14 + variant * 0.006;
}

interface GrassGlint {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** Редкие пятнышки светлой травы устойчивы по клетке и остаются в её центральной зоне. */
function grassGlint(layout: BattleLayout, cell: Cell): GrassGlint | undefined {
  let hash = (Math.imul(cell.col + 1, 0x45d9f3b) ^ Math.imul(cell.row + 1, 0x27d4eb2d)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  if (hash % 4 !== 0) return undefined;
  const center = cellCenter(layout, cell);
  return {
    x: center.x + (((hash >>> 5) % 7) - 3) * layout.cellWidth * 0.018,
    y: center.y + (((hash >>> 10) % 7) - 3) * layout.radius * 0.022,
    radius: Math.min(layout.cellWidth, layout.radius * 2) * 0.03,
  };
}

export function drawBattleField(
  graphics: Phaser.GameObjects.Graphics,
  layout: BattleLayout,
  state: BattleState,
  playerSide: 0 | 1 = 0,
  textured = false,
  siegeArtLayer?: Phaser.GameObjects.Container,
): void {
  graphics.clear();
  siegeArtLayer?.removeAll(true);
  const scene = graphics.scene;
  const towers = towerMarks(state);
  const size = Math.min(layout.cellWidth, layout.radius * 1.9) * 0.55;
  const available = new Set(
    [
      "wall",
      "wall-cracked",
      "gate",
      "gate-open",
      "moat",
      "obstacle",
      "force-field",
      "fire-wall",
      "quicksand",
      "mine",
    ]
      .map((id) => battleAssetKey("field", id))
      .filter((key) => siegeArtLayer !== undefined && scene.textures.exists(key)),
  );
  for (let row = 0; row < BATTLE_HEIGHT; row += 1) {
    for (let col = 0; col < BATTLE_WIDTH; col += 1) {
      const look = cellLook(state, { col, row }, playerSide);
      // На текстурной земле сетка мягче; контуры препятствий и заклинаний сохраняют контраст.
      const texturedGround = textured && look === "field";
      graphics.lineStyle(1.5, FIELD_LINE_COLOR, texturedGround ? 0.58 : 0.9);
      graphics.fillStyle(CELL_LOOK_COLORS[look], texturedGround ? fieldTintAlpha(col, row) : 1);
      tracePath(graphics, cellCorners(layout, { col, row }));
      graphics.fillPath();
      graphics.strokePath();
      const cell = { col, row };
      if (texturedGround && state.siege === null) {
        const glint = grassGlint(layout, cell);
        if (glint !== undefined) {
          graphics.fillStyle(0xd6cb81, 0.14);
          graphics.fillEllipse(glint.x, glint.y, glint.radius * 2, glint.radius * 0.9);
        }
      }
      const artKey =
        fieldArtKey(look) ??
        wallArtKey(look) ??
        gateArtKey(look, cell) ??
        (look === "moat" ? battleAssetKey("field", "moat") : undefined);
      const hasTower = towers.some((tower) => tower.cell.col === col && tower.cell.row === row);
      if (
        !hasTower &&
        artKey !== undefined &&
        available.has(artKey) &&
        siegeArtLayer !== undefined
      ) {
        const { x, y } = cellCenter(layout, cell);
        const artSize = size * (fieldArtKey(look) === undefined ? 1.45 : 1.8);
        siegeArtLayer.add(scene.add.image(x, y, artKey).setDisplaySize(artSize, artSize));
      }
    }
  }
  const towerKey = battleAssetKey("field", "tower");
  const hasTowerArt = siegeArtLayer !== undefined && scene.textures.exists(towerKey);
  for (const { cell } of towers) {
    const { x, y } = cellCenter(layout, cell);
    if (hasTowerArt) {
      const image = scene.add.image(x, y, towerKey).setDisplaySize(size * 1.35, size * 1.35);
      const flag = scene.add.triangle(
        x + size * 0.3,
        y - size * 0.55,
        0,
        0,
        0,
        size * 0.35,
        size * 0.35,
        size * 0.17,
        TOWER_FLAG_COLOR,
      );
      siegeArtLayer.add([image, flag]);
    } else {
      graphics.fillStyle(TOWER_COLOR, 1);
      graphics.fillRect(x - size / 2, y - size / 2, size, size);
      graphics.fillStyle(TOWER_FLAG_COLOR, 1);
      graphics.fillTriangle(x, y - size, x, y - size / 2, x + size / 2, y - size * 0.75);
    }
  }
}
