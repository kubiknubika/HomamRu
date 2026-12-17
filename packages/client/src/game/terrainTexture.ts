import type * as Phaser from "phaser";
import { TILE } from "./geometry.ts";
import { assetKey } from "./mapAssets.ts";
import { drawTerrainDetails } from "./terrainTextureDetails.ts";
import {
  LAND_COLOR,
  LAND_TILE,
  OBSTACLE_COLOR,
  OBSTACLE_TILE,
  ROAD_TILE,
  ROUGH_TILE,
  TERRAIN_ATLAS_COLUMNS,
  TERRAIN_ATLAS_ROWS,
  TERRAIN_KINDS,
  TERRAIN_TEXTURE,
  TERRAIN_TILE_COUNT,
  UNKNOWN_COLOR,
  TERRAIN_VARIANT_COUNT,
  UNKNOWN_TILE,
  terrainAtlasOrigin,
} from "./terrainTiles.ts";

/** Рисует атлас: равнину, скалы, дороги и трудную местность. */
export function createTerrainTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TERRAIN_TEXTURE)) {
    return;
  }
  const graphics = scene.add.graphics();
  const landTints = [
    0x526f43, 0x587747, 0x4e7045, 0x5a7849, 0x537247, 0x607c4b, 0x4b6a40, 0x5a7045, 0x62794a,
    0x4f7146, 0x566f43, 0x5c7d4e, 0x4c6f46, 0x627643, 0x547b49, 0x516a40, 0x526c3f, 0x5d7847,
    0x4f6b3c, 0x647b4a, 0x557143, 0x596e40, 0x4e7344, 0x607646,
  ];
  const rockTints = [
    0x4a514d, 0x515752, 0x484f4c, 0x565a54, 0x4c5550, 0x535852, 0x464d49, 0x585c56, 0x4c534f,
    0x50554f, 0x5b5e57, 0x454d4a, 0x55584f, 0x4a504a, 0x5d6058, 0x49514c, 0x4e5553, 0x5a5e57,
    0x444b49, 0x535850, 0x5b5d56, 0x464e4c, 0x555a54, 0x4b514d,
  ];
  for (let variant = 0; variant < TERRAIN_VARIANT_COUNT; variant += 1) {
    const landX = variant * TILE;
    graphics.fillStyle(landTints[variant] ?? LAND_COLOR, 1);
    graphics.fillRect(landX, 0, TILE, TILE);
    // Мягкие пятна и редкие светлые травинки — запасной рисунок без PNG.
    graphics.fillStyle(0x243d2b, 0.2);
    graphics.fillEllipse(landX + 18 + ((variant * 13) % 30), 17 + ((variant * 9) % 31), 28, 17);
    graphics.fillEllipse(landX + 44 - ((variant * 7) % 24), 48 - ((variant * 5) % 26), 21, 14);
    graphics.fillStyle(0xb6a65e, 0.22);
    for (let fleck = 0; fleck < 5; fleck += 1) {
      const x = landX + 8 + ((variant * 17 + fleck * 23) % (TILE - 16));
      const y = 7 + ((variant * 11 + fleck * 19) % (TILE - 14));
      graphics.fillEllipse(x, y, 3 + (fleck % 2), 2);
    }

    const road = terrainAtlasOrigin(ROAD_TILE + variant);
    graphics.fillStyle(landTints[variant] ?? LAND_COLOR, 1);
    graphics.fillRect(road.x, road.y, TILE, TILE);
    graphics.fillStyle(0x362d1c, 0.22);
    graphics.fillRect(road.x, road.y + TILE * 0.38, TILE, TILE * 0.28);

    const rough = terrainAtlasOrigin(ROUGH_TILE + variant);
    graphics.fillStyle(landTints[variant] ?? LAND_COLOR, 1);
    graphics.fillRect(rough.x, rough.y, TILE, TILE);
    graphics.fillStyle(0x303a25, 0.28);
    graphics.fillRect(rough.x, rough.y, TILE, TILE);
    graphics.fillStyle(0x8c7c48, 0.22);
    graphics.fillEllipse(
      rough.x + 18 + ((variant * 11) % 30),
      rough.y + 22 + ((variant * 7) % 26),
      18,
      10,
    );
    graphics.fillEllipse(
      rough.x + 47 - ((variant * 5) % 21),
      rough.y + 43 - ((variant * 3) % 19),
      15,
      12,
    );

    const rock = terrainAtlasOrigin(OBSTACLE_TILE + variant);
    graphics.fillStyle(rockTints[variant] ?? OBSTACLE_COLOR, 1);
    graphics.fillRect(rock.x, rock.y, TILE, TILE);
    // Несколько перекрывающихся граней вместо квадратной «плитки-преграды».
    graphics.fillStyle(0x68706a, 0.62);
    graphics.fillEllipse(rock.x + 25, rock.y + 38, 36, 39);
    graphics.fillEllipse(rock.x + 43, rock.y + 32, 31, 46);
    graphics.fillStyle(0x38413e, 0.66);
    graphics.fillEllipse(rock.x + 19, rock.y + 43, 27, 25);
    graphics.fillStyle(0x8b8c78, 0.45);
    graphics.fillTriangle(
      rock.x + 7,
      rock.y + 39,
      rock.x + 23,
      rock.y + 13 + (variant % 5),
      rock.x + 35,
      rock.y + 42,
    );
    graphics.fillTriangle(
      rock.x + 29,
      rock.y + 43,
      rock.x + 47,
      rock.y + 16 + (variant % 7),
      rock.x + 60,
      rock.y + 46,
    );

    const unknown = terrainAtlasOrigin(UNKNOWN_TILE + variant);
    // Неразведённая карта — спокойная дымка без повторяющихся «пузырей» и псевдосетки.
    graphics.fillStyle(UNKNOWN_COLOR, 1);
    graphics.fillRect(unknown.x, unknown.y, TILE, TILE);
  }
  graphics.generateTexture(
    TERRAIN_TEXTURE,
    TILE * TERRAIN_ATLAS_COLUMNS,
    TILE * TERRAIN_ATLAS_ROWS,
  );
  graphics.destroy();

  // Берём только успешно загруженные изображения; атласный рисунок выше остаётся запасным.
  const canvas = scene.textures.createCanvas(
    "map-terrain",
    TILE * TERRAIN_ATLAS_COLUMNS,
    TILE * TERRAIN_ATLAS_ROWS,
  );
  if (canvas === null) return;
  const context = canvas.getContext();
  const fallback = scene.textures.get(TERRAIN_TEXTURE).getSourceImage() as CanvasImageSource;
  for (let index = 0; index < TERRAIN_TILE_COUNT; index += 1) {
    const target = terrainAtlasOrigin(index);
    const kind = TERRAIN_KINDS[Math.floor(index / TERRAIN_VARIANT_COUNT)] ?? "land";
    const variant = index % TERRAIN_VARIANT_COUNT;
    const obstacle = kind === "obstacle";
    const base = terrainAtlasOrigin(
      kind === "unknown"
        ? UNKNOWN_TILE + variant
        : obstacle
          ? OBSTACLE_TILE + variant
          : LAND_TILE + variant,
    );
    context.drawImage(fallback, base.x, base.y, TILE, TILE, target.x, target.y, TILE, TILE);
    const key = assetKey("terrain", obstacle ? "obstacle" : "land");
    if (kind !== "unknown" && scene.textures.exists(key)) {
      context.save();
      context.translate(target.x + TILE / 2, target.y + TILE / 2);
      context.rotate((variant % 4) * (Math.PI / 2));
      context.scale(variant >= 8 ? -1 : 1, 1);
      context.drawImage(
        scene.textures.get(key).getSourceImage() as CanvasImageSource,
        -TILE / 2,
        -TILE / 2,
        TILE,
        TILE,
      );
      context.restore();
      // Слегка тонируем исходный спрайт, чтобы клетки не повторялись одинаковыми блоками.
      const tint = (obstacle ? rockTints : landTints)[variant] ?? LAND_COLOR;
      context.save();
      context.globalAlpha = 0.09;
      context.fillStyle = `#${tint.toString(16).padStart(6, "0")}`;
      context.fillRect(target.x, target.y, TILE, TILE);
      context.restore();
    }

    // Разные оттенки и оригинальные детали различают четыре типа местности.
    drawTerrainDetails(context, target, variant, kind);
    // Разведённая местность сохраняет еле заметный ориентир; скрытый туман остаётся цельным.
    if (kind !== "unknown") {
      context.strokeStyle = "rgba(8,14,11,0.02)";
      context.lineWidth = 0.6;
      context.strokeRect(target.x + 0.5, target.y + 0.5, TILE - 1, TILE - 1);
    }
  }
  canvas.refresh();
}
