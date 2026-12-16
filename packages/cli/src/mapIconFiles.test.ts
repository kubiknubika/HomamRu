import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const groups = {
  heroes: ["ratibor", "velena", "gorislav", "milava", "svetozar", "zhdana"],
  guards: [
    "boar",
    "halfling",
    "mummy",
    "nomad",
    "sharpshooter",
    "militia",
    "slinger",
    "armsman",
    "falcon",
    "militia-vet",
    "slinger-ace",
    "falcon-gold",
    "armsman-guard",
    "cavalier",
    "cavalier-lance",
    "champion",
    "champion-paladin",
    "griffin",
    "griffin-silver",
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
    "peasant",
    "rogue",
    "troll",
    "enchanter",
    "golem-gold",
    "golem-diamond",
    "dragon-azure",
    "dragon-crystal",
    "dragon-fairie",
    "dragon-rust",
  ],
  towns: [
    "castle",
    "glade",
    "tower",
    "inferno",
    "dungeon",
    "necropolis",
    "stronghold",
    "fortress",
    "conflux",
  ],
  mines: [
    "alchemist-lab",
    "crystal-cavern",
    "gem-pond",
    "gold-mine",
    "ore-pit",
    "sawmill",
    "sulfur-dune",
  ],
  piles: ["crystal", "gems", "gold", "mercury", "ore", "sulfur", "wood"],
} as const;

/** Восстанавливаем PNG-фильтры, чтобы проверить непрозрачные границы без графических библиотек. */
function pixels(file: Buffer): Buffer {
  expect(file.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect([file.readUInt32BE(16), file.readUInt32BE(20), file[24], file[25], file[28]]).toEqual([
    64, 64, 8, 6, 0,
  ]);
  const chunks: Buffer[] = [];
  for (let offset = 8; offset < file.length;) {
    const length = file.readUInt32BE(offset);
    const kind = file.toString("ascii", offset + 4, offset + 8);
    if (kind === "IDAT") chunks.push(file.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
    if (kind === "IEND") break;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = 64 * 4;
  const out = Buffer.alloc(stride * 64);
  for (let y = 0; y < 64; y++) {
    const filter = raw[y * (stride + 1)] ?? -1;
    expect(filter).toBeGreaterThanOrEqual(0);
    expect(filter).toBeLessThanOrEqual(4);
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const left = x >= 4 ? (out[i - 4] ?? 0) : 0;
      const up = y > 0 ? (out[i - stride] ?? 0) : 0;
      const diagonal = y > 0 && x >= 4 ? (out[i - stride - 4] ?? 0) : 0;
      const p = left + up - diagonal;
      const pa = Math.abs(p - left),
        pb = Math.abs(p - up),
        pc = Math.abs(p - diagonal);
      const predictor =
        filter === 1
          ? left
          : filter === 2
            ? up
            : filter === 3
              ? Math.floor((left + up) / 2)
              : filter === 4
                ? pa <= pb && pa <= pc
                  ? left
                  : pb <= pc
                    ? up
                    : diagonal
                : 0;
      out[i] = ((raw[y * (stride + 1) + 1 + x] ?? 0) + predictor) & 255;
    }
  }
  return out;
}

describe("размер значков на карте", () => {
  it("изображения прозрачны, помещаются в клетку и занимают почти всю её сторону", () => {
    for (const [group, ids] of Object.entries(groups)) {
      for (const id of ids) {
        const rgba = pixels(
          readFileSync(new URL(`../../client/public/assets/${group}/${id}.png`, import.meta.url)),
        );
        const xs: number[] = [],
          ys: number[] = [];
        for (let y = 0; y < 64; y++)
          for (let x = 0; x < 64; x++) {
            if ((rgba[(y * 64 + x) * 4 + 3] ?? 0) > 25) {
              xs.push(x);
              ys.push(y);
            }
          }
        const width = Math.max(...xs) - Math.min(...xs) + 1;
        const height = Math.max(...ys) - Math.min(...ys) + 1;
        expect(Math.max(width, height), `${group}/${id}`).toBeGreaterThanOrEqual(55);
        expect(Math.max(width, height), `${group}/${id}`).toBeLessThanOrEqual(60);
        expect(Math.min(...xs, ...ys), `${group}/${id}`).toBeGreaterThanOrEqual(2);
        expect(Math.max(...xs, ...ys), `${group}/${id}`).toBeLessThanOrEqual(61);
      }
    }
  });
});
