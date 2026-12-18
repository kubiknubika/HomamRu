/**
 * Карты, которые можно открыть на экране.
 * Первая — карта первой версии; новые карты помечены как пробные, остальные — проверочные.
 */
import { createGame } from "@homamru/core";
import type { GameState } from "@homamru/core";
import { parseMapFile } from "@homamru/data";
import { loadDefaults } from "./content.ts";
import duelMapText from "../../../../data/maps/test-opponent.yaml?raw";
import firstMapText from "../../../../data/maps/four-corners.yaml?raw";
import twoPassesText from "../../../../data/maps/two-passes.yaml?raw";
import twoRoutesText from "../../../../data/maps/two-routes.yaml?raw";
import commonShelfText from "../../../../data/maps/common-shelf.yaml?raw";
import outerLoopText from "../../../../data/maps/outer-loop.yaml?raw";
import serpentineText from "../../../../data/maps/serpentine.yaml?raw";
import openValleyText from "../../../../data/maps/open-valley.yaml?raw";
import longDetourText from "../../../../data/maps/long-detour.yaml?raw";
import threeTrailsText from "../../../../data/maps/three-trails.yaml?raw";
import threeFrontiersText from "../../../../data/maps/three-frontiers.yaml?raw";
import fourOutpostsText from "../../../../data/maps/four-outposts.yaml?raw";
import fourGatesText from "../../../../data/maps/four-gates.yaml?raw";
import fourArcsText from "../../../../data/maps/four-arcs.yaml?raw";
import fourProvincesText from "../../../../data/maps/four-provinces.yaml?raw";
import threeApproachesText from "../../../../data/maps/three-approaches.yaml?raw";
import threeNodesText from "../../../../data/maps/three-nodes.yaml?raw";
import guardsMapText from "../../../../data/maps/test-guards.yaml?raw";
import largeMapText from "../../../../data/maps/test-large.yaml?raw";
import mapSpellsMapText from "../../../../data/maps/test-map-spells.yaml?raw";
import objectsMapText from "../../../../data/maps/test-objects.yaml?raw";
import townGuardMapText from "../../../../data/maps/test-town-guard.yaml?raw";
import townMapText from "../../../../data/maps/test-town.yaml?raw";
import gladeMapText from "../../../../data/maps/test-glade.yaml?raw";
import smallMapText from "../../../../data/maps/test-small.yaml?raw";
import terrainMapText from "../../../../data/maps/test-terrain.yaml?raw";

const SEED = 1;

const MAP_FILES = [
  { file: "data/maps/four-corners.yaml", text: firstMapText, label: "Четыре края" },
  { file: "data/maps/two-passes.yaml", text: twoPassesText, label: "Два прохода (пробная)" },
  { file: "data/maps/two-routes.yaml", text: twoRoutesText, label: "Две дороги (пробная)" },
  { file: "data/maps/common-shelf.yaml", text: commonShelfText, label: "Общий уступ (пробная)" },
  { file: "data/maps/outer-loop.yaml", text: outerLoopText, label: "Внешний круг (пробная)" },
  { file: "data/maps/serpentine.yaml", text: serpentineText, label: "Серпантин (пробная)" },
  { file: "data/maps/open-valley.yaml", text: openValleyText, label: "Открытая долина (пробная)" },
  { file: "data/maps/long-detour.yaml", text: longDetourText, label: "Длинный обход (пробная)" },
  { file: "data/maps/three-trails.yaml", text: threeTrailsText, label: "Три тропы (пробная)" },
  {
    file: "data/maps/three-frontiers.yaml",
    text: threeFrontiersText,
    label: "Три рубежа (пробная)",
  },
  {
    file: "data/maps/four-outposts.yaml",
    text: fourOutpostsText,
    label: "Четыре заставы (пробная)",
  },
  {
    file: "data/maps/four-gates.yaml",
    text: fourGatesText,
    label: "Четыре врата (пробная)",
  },
  {
    file: "data/maps/four-arcs.yaml",
    text: fourArcsText,
    label: "Четыре дуги (пробная)",
  },
  {
    file: "data/maps/four-provinces.yaml",
    text: fourProvincesText,
    label: "Четыре провинции (пробная)",
  },
  {
    file: "data/maps/three-approaches.yaml",
    text: threeApproachesText,
    label: "Три подступа (пробная)",
  },
  { file: "data/maps/three-nodes.yaml", text: threeNodesText, label: "Три узла (пробная)" },
  { file: "data/maps/test-opponent.yaml", text: duelMapText, label: "с противником" },
  { file: "data/maps/test-town.yaml", text: townMapText, label: "с городом" },
  { file: "data/maps/test-glade.yaml", text: gladeMapText, label: "с Чащей" },
  { file: "data/maps/test-map-spells.yaml", text: mapSpellsMapText, label: "заклинания карты" },
  { file: "data/maps/test-town-guard.yaml", text: townGuardMapText, label: "город и охранник" },
  { file: "data/maps/test-guards.yaml", text: guardsMapText, label: "с охраной" },
  { file: "data/maps/test-objects.yaml", text: objectsMapText, label: "с объектами" },
  { file: "data/maps/test-small.yaml", text: smallMapText, label: "маленькая пустая" },
  { file: "data/maps/test-large.yaml", text: largeMapText, label: "большая пустая" },
  {
    file: "data/maps/test-terrain.yaml",
    text: terrainMapText,
    label: "дороги и трудная местность",
  },
] as const;

export const MAP_COUNT = MAP_FILES.length;

/** Номер карты по её идентификатору; неизвестная карта — первая. */
export function mapIndexOf(id: string): number {
  const index = MAP_FILES.findIndex((entry) => entry.file.endsWith(`/${id}.yaml`));
  return Math.max(index, 0);
}

/** Полное название карты для подтверждения новой партии. */
export function mapLabel(index: number): string {
  return MAP_FILES[index]?.label ?? "";
}

/** Короткая подпись поля выбора карты; полное имя остаётся доступно отдельно. */
export function mapPickerLabel(index: number): string {
  const label = mapLabel(index);
  if (label === "дороги и трудная местность") return "Пути/рельеф";
  return label.replace(/^./u, (first) => first.toUpperCase());
}

/** Начинает новую партию на карте с данным номером. Ошибка в файле карты — исключение. */
export function startGame(index: number): GameState {
  const entry = MAP_FILES[index];
  if (entry === undefined) {
    throw new Error(`Карты с номером ${index} нет.`);
  }
  const content = loadDefaults();
  const map = parseMapFile(entry.file, entry.text, content);
  const errors = map.ok ? [] : map.errors;
  const created = map.ok ? createGame(map.value, SEED, content) : undefined;
  if (created?.ok) {
    return created.state;
  }
  const all = created === undefined ? errors : created.errors;
  throw new Error(all.map((e) => `${entry.file}: ${e.field}: ${e.message}`).join("\n"));
}
