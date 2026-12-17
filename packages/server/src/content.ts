import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createGame } from "@homamru/core";
import type { GameState, MapDefinition } from "@homamru/core";
import {
  parseBuildingsFile,
  parseCreatureFile,
  parseDefaultsFile,
  parseHeroesFile,
  parseMapFile,
  parseSpellsFile,
} from "@homamru/data";
import type { ContentError, SaveDefaults } from "@homamru/data";

const DATA_DIR = fileURLToPath(new URL("../../../data/", import.meta.url));
const CREATURES_DIR = fileURLToPath(new URL("../../../data/creatures/", import.meta.url));
const MAP_FILE = "data/maps/four-corners.yaml";
const MAP_PATH = fileURLToPath(new URL("../../../data/maps/four-corners.yaml", import.meta.url));

function fail(errors: readonly ContentError[]): never {
  throw new Error(
    errors.map((error) => `${error.file}: ${error.field}: ${error.message}`).join("\n"),
  );
}

function readContent(): SaveDefaults {
  const creatures = readdirSync(CREATURES_DIR)
    .filter((name) => name.endsWith(".json"))
    .toSorted((a, b) => a.localeCompare(b))
    .map((name) => {
      const file = `data/creatures/${name}`;
      const parsed = parseCreatureFile(file, readFileSync(`${CREATURES_DIR}${name}`, "utf8"));
      return parsed.ok ? parsed.value : fail(parsed.errors);
    });
  const buildings = parseBuildingsFile(
    "data/buildings.yaml",
    readFileSync(`${DATA_DIR}buildings.yaml`, "utf8"),
    creatures,
  );
  const heroes = parseHeroesFile(
    "data/heroes.yaml",
    readFileSync(`${DATA_DIR}heroes.yaml`, "utf8"),
  );
  const spells = parseSpellsFile(
    "data/spells.yaml",
    readFileSync(`${DATA_DIR}spells.yaml`, "utf8"),
  );
  if (!buildings.ok || !heroes.ok || !spells.ok) {
    return fail([
      ...(buildings.ok ? [] : buildings.errors),
      ...(heroes.ok ? [] : heroes.errors),
      ...(spells.ok ? [] : spells.errors),
    ]);
  }
  const parsed = parseDefaultsFile(
    "data/defaults.yaml",
    readFileSync(`${DATA_DIR}defaults.yaml`, "utf8"),
    { creatures, buildings: buildings.value, heroes: heroes.value, spells: spells.value },
  );
  return parsed.ok ? parsed.value : fail(parsed.errors);
}

const CONTENT = readContent();
const MAP: MapDefinition = (() => {
  const parsed = parseMapFile(MAP_FILE, readFileSync(MAP_PATH, "utf8"), CONTENT);
  if (!parsed.ok) return fail(parsed.errors);
  // The original two-seat map labels seat 2 as a computer in solo games. In a room, both seats
  // are human; all map geometry, resources, and rules remain unchanged.
  return {
    ...parsed.value,
    players: parsed.value.players.map((player) => ({ ...player, kind: "human" })),
  };
})();

export function createOnlineGame(seed: number): GameState {
  const created = createGame(MAP, seed, CONTENT);
  if (created.ok) return created.state;
  throw new Error(created.errors.map((error) => `${error.field}: ${error.message}`).join("\n"));
}
