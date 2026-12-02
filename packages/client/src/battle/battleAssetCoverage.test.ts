/** Фактические боевые изображения и охрана первой карты. */
import { describe, expect, it } from "vitest";
import { loadCreatures, loadDefaults } from "../game/content.ts";
import { startGame } from "../game/maps.ts";
import { battleAssetEntries, battleAssetKey } from "./battleAssets.ts";

const ids = [
  "golem-diamond",
  "dragon-azure",
  "dragon-crystal",
  "dragon-fairie",
  "dragon-rust",
  "armsman",
  "fireelem-blaze",
  "psychelem",
  "psychelem-will",
  "phoenix",
  "phoenix-eternal",
  "peasant",
  "rogue",
  "troll",
  "enchanter",
  "golem-gold",
  "hydra-ancient",
  "pixie",
  "pixie-radiant",
  "airelem",
  "airelem-storm",
  "waterelem",
  "waterelem-frost",
  "earthlem",
  "earthlem-granite",
  "fireelem",
  "lizardman-crossbow",
  "serpentfly",
  "serpentfly-wasp",
  "basilisk",
  "basilisk-ancient",
  "gorgon",
  "gorgon-queen",
  "bogwyvern",
  "bogwyvern-drake",
  "hydra",
  "orc-thrower",
  "roc",
  "roc-thunder",
  "cyclop",
  "cyclop-lord",
  "behemoth",
  "behemoth-ancient",
  "gnoll",
  "gnoll-hunter",
  "lizardman",
  "power-lich",
  "ghost-dragon",
  "goblin",
  "goblin-raider",
  "wolfrider",
  "wolfrider-alpha",
  "orc",
  "ogre",
  "ogre-brute",
  "wight",
  "wraith",
  "vampire",
  "vampire-lord",
  "lich",
  "deathknight",
  "dread-knight",
  "bonedragon",
  "minotaur",
  "minotaur-king",
  "manticore",
  "manticore-scorpicore",
  "blackdragon",
  "blackdragon-red",
  "skeleton",
  "skeleton-warrior",
  "zombie",
  "zombie-lord",
  "archfiend",
  "archfiend-devil",
  "troglodyte",
  "troglodyte-infernal",
  "harpy",
  "harpy-hag",
  "eye",
  "eye-evil",
  "medusa",
  "medusa-queen",
  "demonling",
  "demonling-magog",
  "hound",
  "hound-cerberus",
  "horned",
  "horned-demon",
  "fiend",
  "fiend-lord",
  "efreet",
  "efreet-sultan",
  "mage",
  "mage-arch",
  "genie",
  "genie-pasha",
  "naga",
  "naga-empress",
  "giant",
  "giant-storm",
  "imp",
  "imp-familiar",
  "wyvern",
  "wyvern-royal",
  "aurochs",
  "aurochs-king",
  "gnome",
  "gnome-rune",
  "gargoyle",
  "gargoyle-obsidian",
  "golem",
  "golem-mithril",
  "kentaur",
  "kentaur-elder",
  "huntress",
  "huntress-ranger",
  "eagle",
  "eagle-storm",
  "ent",
  "ent-ancient",
  "warden",
  "warden-stone",
  "armsman-guard",
  "cavalier",
  "cavalier-lance",
  "champion",
  "champion-paladin",
  "griffin",
  "griffin-silver",
  "boar",
  "falcon",
  "falcon-gold",
  "halfling",
  "militia",
  "militia-vet",
  "mummy",
  "nomad",
  "sharpshooter",
  "slinger",
  "slinger-ace",
] as const;

const entries = battleAssetEntries(ids.map((id) => `units/${id}.png`));
const keys = new Set(entries.map((entry) => entry.key));

describe("боевые изображения первой карты и начального замка", () => {
  it("покрывает все виды охранников первой карты их собственными ключами", () => {
    const state = startGame(0);
    const guards = state.objects.filter((object) => object.type === "guard");
    expect(new Set(guards.map((guard) => guard.creature))).toEqual(
      new Set(["boar", "halfling", "mummy", "nomad", "sharpshooter"]),
    );
    expect(guards.every((guard) => keys.has(battleAssetKey("units", guard.creature)))).toBe(true);
  });

  it("имена файлов соответствуют существам игры и стартовой армии", () => {
    const creatureIds = new Set(loadCreatures().map((creature) => creature.id));
    for (const id of ids) expect(creatureIds.has(id)).toBe(true);
    const armies = startGame(0).heroes.flatMap((hero) => hero.army);
    expect(new Set(armies.map((entry) => entry.creature))).toEqual(new Set(["militia", "slinger"]));
    expect(armies.every((entry) => keys.has(battleAssetKey("units", entry.creature)))).toBe(true);
  });

  it("все 14 обитателей замка и улучшений из данных имеют собственные изображения", () => {
    const buildings = loadDefaults().buildings.filter((building) => building.faction === "castle");
    const creatures = buildings.flatMap((building) =>
      building.dwelling === undefined ? [] : [building.dwelling],
    );
    expect(new Set(creatures).size).toBe(14);
    for (const id of creatures) expect(keys.has(battleAssetKey("units", id))).toBe(true);
  });

  it("все 14 обитателей Чащи имеют собственные изображения", () => {
    const buildings = loadDefaults().buildings.filter((building) => building.faction === "glade");
    const creatures = new Set(
      buildings.flatMap((building) => (building.dwelling === undefined ? [] : [building.dwelling])),
    );
    expect(creatures.size).toBe(14);
    for (const id of creatures) expect(keys.has(battleAssetKey("units", id))).toBe(true);
  });

  it("все 14 обитателей Башни имеют собственные изображения", () => {
    const buildings = loadDefaults().buildings.filter((building) => building.faction === "tower");
    const creatures = new Set(
      buildings.flatMap((building) => (building.dwelling === undefined ? [] : [building.dwelling])),
    );
    expect(creatures.size).toBe(14);
    for (const id of creatures) expect(keys.has(battleAssetKey("units", id))).toBe(true);
  });

  it("все 14 обитателей Инферно имеют собственные изображения", () => {
    const buildings = loadDefaults().buildings.filter((building) => building.faction === "inferno");
    const creatures = new Set(
      buildings.flatMap((building) => (building.dwelling === undefined ? [] : [building.dwelling])),
    );
    expect(creatures.size).toBe(14);
    for (const id of creatures) expect(keys.has(battleAssetKey("units", id))).toBe(true);
  });

  it("все 14 обитателей Подземелья имеют собственные изображения", () => {
    const buildings = loadDefaults().buildings.filter((building) => building.faction === "dungeon");
    const creatures = new Set(
      buildings.flatMap((building) => (building.dwelling === undefined ? [] : [building.dwelling])),
    );
    expect(creatures.size).toBe(14);
    for (const id of creatures) expect(keys.has(battleAssetKey("units", id))).toBe(true);
  });

  it("все 14 обитателей Некрополя имеют собственные изображения", () => {
    const buildings = loadDefaults().buildings.filter(
      (building) => building.faction === "necropolis",
    );
    const creatures = new Set(
      buildings.flatMap((building) => (building.dwelling === undefined ? [] : [building.dwelling])),
    );
    expect(creatures.size).toBe(14);
    for (const id of creatures) expect(keys.has(battleAssetKey("units", id))).toBe(true);
  });

  it("все 14 обитателей Цитадели имеют собственные изображения", () => {
    const buildings = loadDefaults().buildings.filter(
      (building) => building.faction === "stronghold",
    );
    const creatures = new Set(
      buildings.flatMap((building) => (building.dwelling === undefined ? [] : [building.dwelling])),
    );
    expect(creatures.size).toBe(14);
    for (const id of creatures) expect(keys.has(battleAssetKey("units", id))).toBe(true);
  });

  it("все 14 обитателей Крепости имеют собственные изображения", () => {
    const buildings = loadDefaults().buildings.filter(
      (building) => building.faction === "fortress",
    );
    const creatures = new Set(
      buildings.flatMap((building) => (building.dwelling === undefined ? [] : [building.dwelling])),
    );
    expect(creatures.size).toBe(14);
    for (const id of creatures) expect(keys.has(battleAssetKey("units", id))).toBe(true);
  });

  it("все 14 обитателей Согласия имеют собственные изображения", () => {
    const buildings = loadDefaults().buildings.filter((building) => building.faction === "conflux");
    const creatures = new Set(
      buildings.flatMap((building) => (building.dwelling === undefined ? [] : [building.dwelling])),
    );
    expect(creatures.size).toBe(14);
    for (const id of creatures) expect(keys.has(battleAssetKey("units", id))).toBe(true);
  });

  it("новые нейтралы имеют собственные изображения и отмечены как нейтральные", () => {
    const creatures = loadCreatures();
    for (const id of ["peasant", "rogue", "troll", "enchanter", "golem-gold"]) {
      expect(creatures.find((creature) => creature.id === id)?.neutral).toBe(true);
      expect(keys.has(battleAssetKey("units", id))).toBe(true);
    }
  });

  it("все существа из данных имеют собственные боевые изображения", () => {
    const creatures = loadCreatures();
    expect(creatures).toHaveLength(141);
    expect(creatures.filter((creature) => creature.neutral)).toHaveLength(15);
    expect(new Set(ids)).toEqual(new Set(creatures.map((creature) => creature.id)));
    for (const creature of creatures)
      expect(keys.has(battleAssetKey("units", creature.id))).toBe(true);
  });

  it("сохраняет разные точные ключи улучшений и не подменяет неподготовленные виды", () => {
    for (const id of ids) expect(keys.has(battleAssetKey("units", id))).toBe(true);
    expect(keys.size).toBe(ids.length);
    expect(keys.has(battleAssetKey("units", "militia-veteran"))).toBe(false);
  });
});
