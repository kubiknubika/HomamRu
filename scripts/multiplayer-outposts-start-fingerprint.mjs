// Нормализует только четыре стартовые клетки героев к исходной карте застав.
// node scripts/multiplayer-outposts-start-fingerprint.mjs 1 12
import { createHash } from "node:crypto";
import { createGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations } from "./multiplayer-balance-lib.mjs";

const [firstText, countText, ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  extra.length ||
  ![first, count, first + count - 1].every((value) => Number.isSafeInteger(value) && value > 0)
)
  throw new Error("Укажите первый сид и число сидов.");
const map = loadRivalsMap("four-outposts");
const original = [
  [3, 3],
  [27, 3],
  [27, 27],
  [3, 27],
];
const experiment = [
  [4, 5],
  [25, 4],
  [26, 25],
  [5, 26],
];
if (map.players.length !== 4) throw new Error("Нужны четыре стартовые позиции.");
const coords = map.players.map(({ hero }) => [hero.x, hero.y]);
if (
  JSON.stringify(coords) !== JSON.stringify(original) &&
  JSON.stringify(coords) !== JSON.stringify(experiment)
)
  throw new Error("Неизвестные стартовые позиции.");
function normalize(position) {
  const index = coords.findIndex(([x, y]) => x === position.x && y === position.y);
  if (index < 0) throw new Error("Неизвестная клетка стартового героя.");
  return { ...position, x: original[index][0], y: original[index][1] };
}
const content = loadDefaults();
const rows = [];
for (const order of permutations(map.players.map((_, index) => index))) {
  for (let seed = first; seed < first + count; seed += 1) {
    const game = createGame(assignSides(map, order), seed, content);
    if (!game.ok) throw new Error(JSON.stringify(game.errors));
    const normalized = {
      ...game.state,
      map: { ...game.state.map, starts: game.state.map.starts.map(normalize) },
      heroes: game.state.heroes.map(normalize),
    };
    rows.push({
      seed,
      order,
      fingerprint: createHash("sha256").update(JSON.stringify(normalized)).digest("hex"),
    });
  }
}
process.stdout.write(
  `${JSON.stringify({ mapId: "four-outposts", firstSeed: first, seedCount: count, rows })}\n`,
);
