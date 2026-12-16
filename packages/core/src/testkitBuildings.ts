/** Набор зданий для тестов ядра. */
import { CASTLE_TOP_BUILDINGS } from "./castleTopBuildings.ts";
import { GUILD_TOP } from "./guildTop.ts";
import { GLADE_BUILDINGS } from "./gladeBuildings.ts";
import { TOWER_BUILDINGS } from "./towerBuildings.ts";
import { INFERNO_BUILDINGS } from "./infernoBuildings.ts";
import { DUNGEON_BUILDINGS } from "./dungeonBuildings.ts";
import { NECROPOLIS_BUILDINGS } from "./necropolisBuildings.ts";
import { STRONGHOLD_BUILDINGS } from "./strongholdBuildings.ts";
import { FORTRESS_BUILDINGS } from "./fortressBuildings.ts";
import { CONFLUX_BUILDINGS } from "./confluxBuildings.ts";
import { UPGRADE_BUILDINGS } from "./upgradeBuildings.ts";
import type { BuildingDefinition } from "./types.ts";

/** Здания для тестов: те же, что в data/buildings.yaml (30-town.md). */
export const BUILDINGS: readonly BuildingDefinition[] = [
  ...GLADE_BUILDINGS,
  { id: "tavern", name: "Таверна", cost: { gold: 500, wood: 5 }, requires: [], tavern: true },
  { id: "town-hall", name: "Ратуша", cost: { gold: 2500 }, requires: ["tavern"], income: 1000 },
  { id: "fort", name: "Форт", cost: { gold: 5000, wood: 20, ore: 20 }, requires: [] },
  {
    id: "citadel",
    name: "Цитадель",
    cost: { gold: 2500, ore: 5 },
    requires: ["fort"],
    growthPercent: 50,
  },
  {
    id: "castle",
    name: "Замок",
    cost: { gold: 5000, wood: 10, ore: 10 },
    requires: ["citadel"],
    growthPercent: 100,
  },
  { id: "smithy", name: "Кузница", cost: { gold: 1000, wood: 5 }, requires: [] },
  { id: "market", name: "Рынок", cost: { gold: 500, wood: 5 }, requires: [], market: true },
  {
    id: "mage-guild",
    name: "Гильдия магов",
    cost: { gold: 2000, wood: 5, ore: 5 },
    requires: [],
    mageGuild: 1,
  },
  {
    id: "mage-guild-2",
    name: "Гильдия магов, уровень 2",
    cost: { gold: 1000, wood: 5, ore: 5, mercury: 4, sulfur: 4, crystal: 4, gems: 4 },
    requires: ["mage-guild"],
    mageGuild: 2,
  },
  {
    id: "mage-guild-3",
    name: "Гильдия магов, уровень 3",
    cost: { gold: 1000, wood: 5, ore: 5, mercury: 6, sulfur: 6, crystal: 6, gems: 6 },
    requires: ["mage-guild-2"],
    mageGuild: 3,
  },
  {
    id: "mage-guild-4",
    name: "Гильдия магов, уровень 4",
    cost: { gold: 1000, wood: 5, ore: 5, mercury: 8, sulfur: 8, crystal: 8, gems: 8 },
    requires: ["mage-guild-3"],
    mageGuild: 4,
  },
  // Пятый круг (docs/content/towns.md): один он открывает три заклинания пятого круга.
  ...GUILD_TOP,
  {
    id: "militia-yard",
    name: "Двор ополченцев",
    cost: { gold: 500, ore: 10 },
    requires: ["fort"],
    dwelling: "militia",
    faction: "castle",
  },
  {
    id: "slinger-range",
    name: "Стрельбище пращников",
    cost: { gold: 1000, wood: 5, ore: 5 },
    requires: ["militia-yard"],
    dwelling: "slinger",
    faction: "castle",
  },
  {
    id: "barracks",
    name: "Казарма",
    cost: { gold: 2000, ore: 5 },
    requires: ["smithy", "militia-yard"],
    dwelling: "armsman",
    faction: "castle",
  },
  {
    id: "falcon-tower",
    name: "Соколиная башня",
    cost: { gold: 1000, ore: 5 },
    requires: ["barracks"],
    dwelling: "falcon",
    faction: "castle",
  },
  // Жилища людей 5–7 уровней: в конце списка, чтобы порядок прежних зданий не менялся.
  ...CASTLE_TOP_BUILDINGS,
  // Третий замок — в конце: порядок значим для тестов, которые берут первые здания списка.
  ...TOWER_BUILDINGS,
  ...INFERNO_BUILDINGS,
  ...DUNGEON_BUILDINGS,
  ...NECROPOLIS_BUILDINGS,
  ...STRONGHOLD_BUILDINGS,
  ...FORTRESS_BUILDINGS,
  ...CONFLUX_BUILDINGS,
  ...UPGRADE_BUILDINGS,
];
