// Отпечаток стартовой партии после приведения двух вариантов застав к исходной сетке.
// node scripts/multiplayer-outposts-zone-fingerprint.mjs 1 12
import { createHash } from "node:crypto";
import { createGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations } from "./multiplayer-balance-lib.mjs";

const [firstText, countText, ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  extra.length ||
  ![first, count, first + count - 1].every((n) => Number.isSafeInteger(n) && n > 0)
) {
  throw new Error("Укажите первый сид и число сидов.");
}
const map = loadRivalsMap("four-outposts");
const width = map.terrain.length;
if ((width !== 31 && width !== 41) || map.terrain.some((row) => row !== ".".repeat(width))) {
  throw new Error("Ожидается открытая карта 31×31 или 41×41.");
}
const expanded = width === 41;
function axis(value) {
  if (value <= 10) return value;
  if (value >= width - 11 && value < width) return value - (expanded ? 10 : 0);
  throw new Error("Объект вне четырёх исходных стартовых зон");
}
function normalize(position) {
  return { ...position, x: axis(position.x), y: axis(position.y) };
}
const content = loadDefaults();
const rows = [];
for (const order of permutations(map.players.map((_, i) => i))) {
  for (let seed = first; seed < first + count; seed += 1) {
    const created = createGame(assignSides(map, order), seed, content);
    if (!created.ok) throw new Error(JSON.stringify(created.errors));
    const state = created.state;
    const normalized = {
      ...state,
      map: {
        ...state.map,
        width: 31,
        height: 31,
        terrain: Array(31).fill(".".repeat(31)),
        starts: state.map.starts.map(normalize),
      },
      heroes: state.heroes.map(normalize),
      objects: state.objects.map(normalize),
    };
    rows.push({
      order,
      seed,
      fingerprint: createHash("sha256").update(JSON.stringify(normalized)).digest("hex"),
    });
  }
}
process.stdout.write(`${JSON.stringify({ firstSeed: first, seedCount: count, rows })}\n`);
