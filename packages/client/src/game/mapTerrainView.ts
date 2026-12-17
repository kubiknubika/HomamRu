/** Карта местности, личная разведка и затемнение уже посещённых клеток. */
import { UNKNOWN_TERRAIN } from "@homamru/core";
import type { GameState } from "@homamru/core";
import type * as Phaser from "phaser";
import { TILE } from "./geometry.ts";
import { mapPresentation } from "./view.ts";
import { drawTerrainFogEdges, terrainFogEdges } from "./terrainFog.ts";
import { drawTerrainRims } from "./terrainRims.ts";
import { TERRAIN_TEXTURE, terrainTileIndex } from "./terrainTiles.ts";
import { createTerrainTexture } from "./terrainTexture.ts";

export class MapTerrainView {
  private terrainLayer: Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer | null =
    null;
  private terrainFog: Phaser.GameObjects.Graphics | undefined;
  private terrainRims: Phaser.GameObjects.Graphics | undefined;
  private terrainKey: string | undefined;

  constructor(private readonly scene: Phaser.Scene) {}

  create(state: GameState): void {
    createTerrainTexture(this.scene);
    const { terrain } = mapPresentation(state);
    const data = terrain.map((row, y) =>
      [...row].map((symbol, x) => terrainTileIndex(symbol, x, y)),
    );
    const tilemap = this.scene.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tileset = tilemap.addTilesetImage(
      "terrain",
      this.scene.textures.exists("map-terrain") ? "map-terrain" : TERRAIN_TEXTURE,
      TILE,
      TILE,
      0,
      0,
    );
    if (tileset === null) {
      throw new Error("Не удалось создать набор плиток местности.");
    }
    this.terrainLayer = tilemap.createLayer(0, tileset, 0, 0);
    this.terrainFog = this.scene.add.graphics().setDepth(0.25);
    this.update(state);
  }

  /** Скрывает неизведанный рельеф и затемняет разведанное, но не видимое сейчас. */
  update(state: GameState): void {
    const { terrain, visibleTerrain } = mapPresentation(state);
    const key = terrain.join("\n");
    if (key !== this.terrainKey) {
      for (let y = 0; y < terrain.length; y += 1) {
        for (let x = 0; x < (terrain[y]?.length ?? 0); x += 1) {
          const symbol = terrain[y]?.[x] ?? UNKNOWN_TERRAIN;
          this.terrainLayer?.putTileAt(terrainTileIndex(symbol, x, y), x, y, false);
        }
      }
      if (this.terrainLayer !== null && "generateLayerDataTexture" in this.terrainLayer) {
        this.terrainLayer.generateLayerDataTexture();
      }
      this.terrainKey = key;
      this.terrainRims?.destroy();
      this.terrainRims = drawTerrainRims(this.scene, terrain);
    }

    const fog = this.terrainFog;
    fog?.clear();
    fog?.fillStyle(0x111820, 0.3);
    for (let y = 0; y < terrain.length; y += 1) {
      const row = terrain[y] ?? "";
      for (let x = 0; x < row.length; x += 1) {
        if (row[x] !== UNKNOWN_TERRAIN && visibleTerrain[y]?.[x] !== true) {
          fog?.fillRect(x * TILE, y * TILE, TILE, TILE);
        }
      }
    }
    if (fog !== undefined) {
      drawTerrainFogEdges(fog, terrainFogEdges(terrain, visibleTerrain));
    }
  }
}
