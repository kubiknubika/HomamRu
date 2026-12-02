// Сравнение изменений ИИ при одинаковой карте, расстановке, очереди и сидах.
// node scripts/balance-change-compare.mjs before.json after.json
import { readFileSync } from "node:fs";

const [beforeFile, afterFile, extra] = process.argv.slice(2);
if (beforeFile === undefined || afterFile === undefined || extra !== undefined) {
  throw new Error("Укажите два файла серии: до и после изменения.");
}
const before = JSON.parse(readFileSync(beforeFile, "utf8"));
const after = JSON.parse(readFileSync(afterFile, "utf8"));
if (
  typeof before.mapId !== "string" ||
  typeof before.mode !== "string" ||
  before.mapId !== after.mapId ||
  before.mode !== after.mode ||
  !Array.isArray(before.games) ||
  !Array.isArray(after.games) ||
  before.games.length === 0 ||
  before.games.length !== after.games.length
) {
  throw new Error("Серии должны иметь одинаковые карту, вариант и ненулевое число партий.");
}
const report = {
  mapId: before.mapId,
  mode: before.mode,
  count: before.games.length,
  first: before.games[0]?.first,
  deadline: { introduced: [], resolved: [], unchangedByTime: [], unchangedBeforeTime: [] },
  winnerChanged: [],
};
const seeds = new Set();
for (const [index, a] of before.games.entries()) {
  const b = after.games[index];
  if (
    a === null ||
    typeof a !== "object" ||
    b === null ||
    typeof b !== "object" ||
    !Number.isSafeInteger(a.seed) ||
    a.seed < 1 ||
    seeds.has(a.seed) ||
    a.seed !== b.seed ||
    typeof a.fingerprint !== "string" ||
    !/^[a-f0-9]{64}$/.test(a.fingerprint) ||
    a.fingerprint !== b.fingerprint ||
    ![0, 1].includes(a.first) ||
    a.first !== b.first ||
    a.first !== report.first ||
    ![0, 1].includes(a.winner) ||
    ![0, 1].includes(b.winner) ||
    typeof a.byTime !== "boolean" ||
    typeof b.byTime !== "boolean"
  ) {
    throw new Error(`Пара ${index}: разные или некорректные сиды, состояния, очередь или исходы.`);
  }
  seeds.add(a.seed);
  const category = a.byTime
    ? b.byTime
      ? "unchangedByTime"
      : "resolved"
    : b.byTime
      ? "introduced"
      : "unchangedBeforeTime";
  report.deadline[category].push(a.seed);
  if (a.winner !== b.winner) report.winnerChanged.push(a.seed);
}
process.stdout.write(`${JSON.stringify(report)}\n`);
