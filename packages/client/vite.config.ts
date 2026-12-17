import react from "@vitejs/plugin-react";
import { readdirSync } from "node:fs";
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

// Список UI-изображений фиксируется при старте и сборке, выбор — по точному ID.
const uiFiles = (() => {
  try {
    return readdirSync(resolve(assetsDir, "ui"), { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
})();
const heroPortraits = uiFiles
  .filter((name) => /^[a-z0-9]+(?:-[a-z0-9]+)*-portrait\.jpg$/.test(name))
  .map((name) => name.slice(0, -"-portrait.jpg".length));
const townBackdrops = uiFiles
  .filter((name) => /^[a-z0-9]+(?:-[a-z0-9]+)*-town\.jpg$/.test(name))
  .map((name) => name.slice(0, -"-town.jpg".length));

const hudPictures = uiFiles
  .filter((name) => /^hud-[a-z0-9]+(?:-[a-z0-9]+)*\.png$/.test(name))
  .map((name) => name.slice("hud-".length, -".png".length));

const scenePictures = uiFiles
  .filter((name) => /^scene-(menu|victory|defeat)\.jpg$/.test(name))
  .map((name) => name.slice("scene-".length, -".jpg".length));

const buildingPictures = uiFiles
  .filter((name) => /^building-[a-z0-9]+(?:-[a-z0-9]+)*\.png$/.test(name))
  .map((name) => name.slice("building-".length, -".png".length));

const spellPictures = uiFiles
  .filter((name) => /^spell-[a-z0-9]+(?:-[a-z0-9]+)*\.png$/.test(name))
  .map((name) => name.slice("spell-".length, -".png".length));

const skillPictures = uiFiles
  .filter((name) => /^skill-[a-z0-9]+(?:-[a-z0-9]+)*\.png$/.test(name))
  .map((name) => name.slice("skill-".length, -".png".length));

const statPictures = uiFiles
  .filter((name) => /^stat-[a-z0-9]+(?:-[a-z0-9]+)*\.png$/.test(name))
  .map((name) => name.slice("stat-".length, -".png".length));

const resourceAssets = ["saint11", "fivem", "horizons"].flatMap((style) => {
  try {
    return readdirSync(resolve(assetsDir, "resources", style), { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".png"))
      .map((entry) => `resources/${style}/${entry.name}`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
});

const audioAssets = ["music", "effects"].flatMap((group) => {
  try {
    return readdirSync(resolve(assetsDir, "audio", group), { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(ogg|mp3|wav)$/.test(entry.name))
      .map((entry) => `audio/${group}/${entry.name}`);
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
    MAP_ASSETS: JSON.stringify([...mapAssets, ...resourceAssets]),
    RESOURCE_ASSETS: JSON.stringify(resourceAssets),
    AUDIO_ASSETS: JSON.stringify(audioAssets),
    BATTLE_ASSETS: JSON.stringify(battleAssets),
    HERO_PORTRAITS: JSON.stringify(heroPortraits),
    TOWN_BACKDROPS: JSON.stringify(townBackdrops),
    BUILDING_PICTURES: JSON.stringify(buildingPictures),
    SPELL_PICTURES: JSON.stringify(spellPictures),
    SKILL_PICTURES: JSON.stringify(skillPictures),
    STAT_PICTURES: JSON.stringify(statPictures),
    SCENE_PICTURES: JSON.stringify(scenePictures),
    HUD_PICTURES: JSON.stringify(hudPictures),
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
    proxy: {
      "/multiplayer": { target: "ws://127.0.0.1:8787", ws: true },
      "/health": { target: "http://127.0.0.1:8787" },
    },
  },
  build: {
    // Phaser целиком весит больше стандартного порога предупреждения.
    chunkSizeWarningLimit: 2000,
  },
});
