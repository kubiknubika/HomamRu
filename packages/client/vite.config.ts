import react from "@vitejs/plugin-react";
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

// Снимок доступных файлов: отсутствие каталога или PNG не вызывает сетевых запросов.
const assetsDir = resolve(import.meta.dirname, "public/assets");
const groups = ["terrain", "heroes", "guards", "towns", "mines", "piles"];
const mapAssets = groups.flatMap((group) => {
  try {
    return readdirSync(resolve(assetsDir, group), { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".png"))
      .map((entry) => `${group}/${entry.name}`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
});

const battleAssets = ["units", "field"].flatMap((group) => {
  try {
    return readdirSync(resolve(assetsDir, "battle", group), { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".png"))
      .map((entry) => `${group}/${entry.name}`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
});

export default defineConfig({
  define: {
    MAP_ASSETS: JSON.stringify(mapAssets),
    BATTLE_ASSETS: JSON.stringify(battleAssets),
    HERO_PORTRAITS: JSON.stringify(
      existsSync(resolve(assetsDir, "ui/ratibor-portrait.jpg")) ? ["ratibor"] : [],
    ),
    TOWN_BACKDROPS: JSON.stringify(
      existsSync(resolve(assetsDir, "ui/castle-town.jpg")) ? ["castle"] : [],
    ),
  },
  // Относительные пути нужны, чтобы сборка работала внутри приложения Android.
  base: "./",
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    // Адрес живого превью в песочнице агента.
    allowedHosts: [".e2b.app"],
  },
  build: {
    // Phaser целиком весит больше стандартного порога предупреждения.
    chunkSizeWarningLimit: 2000,
  },
});
