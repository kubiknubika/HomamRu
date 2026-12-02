// Отпечатки полных начальных состояний для сверки двух изолированных версий.
// node scripts/multiplayer-state-fingerprint.mjs four-outposts 1 12
import { createHash } from "node:crypto";
import { createGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations } from "./multiplayer-balance-lib.mjs";

const [mapId, firstText, countText, ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  !mapId ||
  !/^[a-z0-9-]+$/.test(mapId) ||
  extra.length ||
  ![first, count, first + count - 1].every((n) => Number.isSafeInteger(n) && n > 0)
) {
  throw new Error("Укажите карту, первый сид и число сидов.");
}
const map = loadRivalsMap(mapId);
if (map.players.length !== 3 && map.players.length !== 4)
  throw new Error("Нужна карта на 3–4 игроков.");
const content = loadDefaults();
const rows = [];
for (const order of permutations(map.players.map((_, i) => i))) {
  for (let seed = first; seed < first + count; seed += 1) {
    const game = createGame(assignSides(map, order), seed, content);
    if (!game.ok) throw new Error(JSON.stringify(game.errors));
    rows.push({
      seed,
      order,
      fingerprint: createHash("sha256").update(JSON.stringify(game.state)).digest("hex"),
    });
  }
}
process.stdout.write(`${JSON.stringify({ mapId, firstSeed: first, seedCount: count, rows })}\n`);
