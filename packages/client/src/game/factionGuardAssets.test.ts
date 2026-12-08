import { describe, expect, it } from "vitest";
import { assetKey, objectAsset } from "./mapAssets.ts";
import { sceneWith } from "./mapAssetsTestKit.ts";
import { createObjectStub } from "./objectStubs.ts";

const factions = [
  {
    name: "Башни",
    ids: [
      "gnome",
      "gnome-rune",
      "gargoyle",
      "gargoyle-obsidian",
      "golem",
      "golem-mithril",
      "mage",
      "mage-arch",
      "genie",
      "genie-pasha",
      "naga",
      "naga-empress",
      "giant",
      "giant-storm",
    ],
    base: "golem",
    upgraded: "golem-mithril",
    nameRu: "Мифриловый голем",
    letter: "М",
  },
  {
    name: "Инферно",
    ids: [
      "imp",
      "imp-familiar",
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
      "archfiend",
      "archfiend-devil",
    ],
    base: "imp",
    upgraded: "imp-familiar",
    nameRu: "Фамильяр",
    letter: "Ф",
  },
  {
    name: "Подземелья",
    ids: [
      "troglodyte",
      "troglodyte-infernal",
      "harpy",
      "harpy-hag",
      "eye",
      "eye-evil",
      "medusa",
      "medusa-queen",
      "minotaur",
      "minotaur-king",
      "manticore",
      "manticore-scorpicore",
      "blackdragon",
      "blackdragon-red",
    ],
    base: "eye",
    upgraded: "eye-evil",
    nameRu: "Злой глаз",
    letter: "З",
  },
  {
    name: "Некрополя",
    ids: [
      "skeleton",
      "skeleton-warrior",
      "zombie",
      "zombie-lord",
      "wight",
      "wraith",
      "vampire",
      "vampire-lord",
      "lich",
      "power-lich",
      "deathknight",
      "dread-knight",
      "bonedragon",
      "ghost-dragon",
    ],
    base: "skeleton",
    upgraded: "skeleton-warrior",
    nameRu: "Скелет-воин",
    letter: "С",
  },
  {
    name: "Цитадели",
    ids: [
      "goblin",
      "goblin-raider",
      "wolfrider",
      "wolfrider-alpha",
      "orc",
      "orc-thrower",
      "ogre",
      "ogre-brute",
      "roc",
      "roc-thunder",
      "cyclop",
      "cyclop-lord",
      "behemoth",
      "behemoth-ancient",
    ],
    base: "goblin",
    upgraded: "goblin-raider",
    nameRu: "Гоблин-налётчик",
    letter: "Г",
  },
  {
    name: "Крепости",
    ids: [
      "gnoll",
      "gnoll-hunter",
      "lizardman",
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
      "hydra-ancient",
    ],
    base: "gnoll",
    upgraded: "gnoll-hunter",
    nameRu: "Гнолл-охотник",
    letter: "Г",
  },
  {
    name: "Согласия",
    ids: [
      "pixie",
      "pixie-radiant",
      "airelem",
      "airelem-storm",
      "waterelem",
      "waterelem-frost",
      "earthlem",
      "earthlem-granite",
      "fireelem",
      "fireelem-blaze",
      "psychelem",
      "psychelem-will",
      "phoenix",
      "phoenix-eternal",
    ],
    base: "pixie",
    upgraded: "pixie-radiant",
    nameRu: "Сияющая фея",
    letter: "С",
  },
];

describe.each(factions)("охранники $name", ({ ids, base, upgraded, nameRu, letter }) => {
  it("используют точные ID и буквенные заглушки при отсутствии PNG", () => {
    const guards = ids.map((creature) => ({
      id: creature,
      type: "guard" as const,
      x: 0,
      y: 0,
      creature,
      count: 1,
      power: 1000,
    }));
    const keys = ids.map((id) => assetKey("guards", id));
    expect(guards.map(objectAsset)).toEqual(keys);
    const loaded = sceneWith(keys);
    const missing = sceneWith([]);
    for (const guard of guards) {
      createObjectStub(loaded.scene, guard, "Охранник");
      createObjectStub(missing.scene, guard, "Охранник");
    }
    for (const key of keys) expect(loaded.parts).toContain(key);
    expect(loaded.parts.filter((part) => part === "size:64x64")).toHaveLength(ids.length);
    expect(missing.parts.filter((part) => part === "text:О")).toHaveLength(ids.length);
  });
  it("при отсутствии улучшения не подменяет его базовым существом", () => {
    const scene = sceneWith([assetKey("guards", base)]);
    createObjectStub(
      scene.scene,
      {
        id: "g",
        type: "guard",
        x: 0,
        y: 0,
        creature: upgraded,
        count: 1,
        power: 1000,
      },
      nameRu,
    );
    expect(scene.parts).toContain(`text:${letter}`);
    expect(scene.parts).not.toContain(assetKey("guards", base));
  });
});
