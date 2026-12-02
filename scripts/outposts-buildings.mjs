// Игры и отпечатки экспериментальных застав; исходная карта и игра не изменяются.
import { createHash } from "node:crypto";
import { createGame, playComputerGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations, summarize } from "./multiplayer-balance-lib.mjs";
import { normalizeState, transformMap, variants } from "./outposts-buildings-lib.mjs";

const [variant, firstText, countText, option, ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  !variants.includes(variant) ||
  extra.length ||
  (option !== undefined && option !== "--hash-only") ||
  ![first, count, first + count - 1].every((n) => Number.isSafeInteger(n) && n > 0)
)
  throw new Error("Укажите вариант, первый сид, число сидов и необязательный --hash-only.");
const map = transformMap(loadRivalsMap("four-outposts"), variant),
  content = loadDefaults();
const orders = permutations([0, 1, 2, 3]),
  rows = [],
  games = [],
  failures = [],
  unfinished = [];
const hash = (state) => createHash("sha256").update(JSON.stringify(state)).digest("hex");
for (const order of orders)
  for (let seed = first; seed < first + count; seed++) {
    try {
      const created = createGame(assignSides(map, order), seed, content);
      if (!created.ok) throw new Error(JSON.stringify(created.errors));
      rows.push({
        seed,
        order,
        fingerprint: hash(normalizeState(created.state, variant)),
        actualFingerprint: hash(created.state),
      });
      if (option === "--hash-only") continue;
      let byTime = false;
      const game = playComputerGame(created.state, map.daysLimit ?? 120, (_state, events) => {
        byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
      });
      if (game.problems.length) failures.push({ seed, order, errors: game.problems });
      else if (game.state.outcome === null) unfinished.push({ seed, order, day: game.state.day });
      else if (game.state.outcome !== "victory" || game.state.winner === null)
        failures.push({ seed, order, errors: ["Неожиданный исход"] });
      else games.push({ seed, order, winner: game.state.winner, day: game.state.day, byTime });
    } catch (error) {
      failures.push({ seed, order, errors: [String(error)] });
    }
  }
process.stdout.write(
  `${JSON.stringify({ mapId: "four-outposts", variant, firstSeed: first, seedCount: count, rows, games, summary: summarize(4, games), unfinished, failures }, null, 2)}\n`,
);
if (
  failures.length ||
  unfinished.length ||
  rows.length !== count * orders.length ||
  (option !== "--hash-only" && games.length !== rows.length)
)
  process.exitCode = 1;
