// Все перестановки стартовых позиций и очереди: node scripts/multiplayer-balance.mjs three-frontiers 1 30
import { createGame, playComputerGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations, summarize } from "./multiplayer-balance-lib.mjs";

const [mapId, firstText = "1", countText = "30", ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  !mapId ||
  !/^[a-z0-9-]+$/.test(mapId) ||
  extra.length > 0 ||
  ![first, count, first + count - 1].every((value) => Number.isSafeInteger(value) && value > 0)
)
  throw new Error("Укажите карту на 3–4 игроков, первый сид и число сидов.");
const map = loadRivalsMap(mapId);
const players = map.players.length;
if (players !== 3 && players !== 4) throw new Error("Нужна карта на 3–4 игроков.");
const content = loadDefaults();
const orders = permutations(Array.from({ length: players }, (_, index) => index));
const games = [];
const failures = [];
const unfinished = [];
for (const order of orders) {
  const arranged = assignSides(map, order);
  for (let seed = first; seed < first + count; seed += 1) {
    try {
      const created = createGame(arranged, seed, content);
      if (!created.ok) {
        failures.push({ order, seed, errors: created.errors });
        continue;
      }
      let byTime = false;
      const game = playComputerGame(created.state, map.daysLimit ?? 120, (_state, events) => {
        byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
      });
      if (game.problems.length > 0) {
        failures.push({ order, seed, errors: game.problems, day: game.state.day });
      } else if (game.state.outcome === null) {
        unfinished.push({ order, seed, day: game.state.day });
      } else if (game.state.outcome !== "victory" || game.state.winner === null) {
        failures.push({
          order,
          seed,
          errors: ["Неожиданный исход без победителя"],
          day: game.state.day,
        });
      } else {
        games.push({ order, seed, winner: game.state.winner, day: game.state.day, byTime });
      }
    } catch (error) {
      failures.push({ order, seed, errors: [String(error)] });
    }
  }
}
process.stdout.write(
  `${JSON.stringify({ mapId, firstSeed: first, seedCount: count, players, permutations: orders.length, summary: summarize(players, games), unfinished, failures, games }, null, 2)}\n`,
);
if (failures.length > 0 || unfinished.length > 0 || games.length !== count * orders.length)
  process.exitCode = 1;
