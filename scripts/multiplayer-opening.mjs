// Все начальные перестановки: node scripts/multiplayer-opening.mjs four-outposts 1 30
import { createHash } from "node:crypto";
import { createGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations } from "./multiplayer-balance-lib.mjs";
import { traceOpening } from "./multiplayer-opening-lib.mjs";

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
const games = [];
const failures = [];
const orders = permutations(map.players.map((_, i) => i));
for (const order of orders) {
  for (let seed = first; seed < first + count; seed += 1) {
    try {
      const created = createGame(assignSides(map, order), seed, content);
      if (!created.ok) throw new Error(JSON.stringify(created.errors));
      const { state, ...opening } = traceOpening(created.state);
      games.push({
        seed,
        order,
        ...opening,
        stopped: {
          day: state.day,
          outcome: state.outcome,
          winner: state.winner,
          fingerprint: createHash("sha256").update(JSON.stringify(state)).digest("hex"),
        },
      });
    } catch (error) {
      failures.push({ seed, order, error: String(error) });
    }
  }
}
process.stdout.write(
  `${JSON.stringify({ mapId, firstSeed: first, seedCount: count, maxDay: 7, games, failures })}\n`,
);
if (failures.length || games.length !== count * orders.length) process.exitCode = 1;
