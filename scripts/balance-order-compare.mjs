// Сравнить два вывода balance-order-series.mjs, проверив идентичность стартовых состояний.
import { readFileSync } from "node:fs";

const [normalFile, reverseFile, extra] = process.argv.slice(2);
if (normalFile === undefined || reverseFile === undefined || extra !== undefined) {
  throw new Error("Укажите два файла: обычный и с обратной очередью.");
}
const normal = JSON.parse(readFileSync(normalFile, "utf8"));
const reversed = JSON.parse(readFileSync(reverseFile, "utf8"));
if (
  typeof normal.mapId !== "string" ||
  normal.mapId.length === 0 ||
  typeof normal.mode !== "string" ||
  normal.mode.length === 0 ||
  normal.mapId !== reversed.mapId ||
  normal.mode !== reversed.mode ||
  !Array.isArray(normal.games) ||
  !Array.isArray(reversed.games) ||
  normal.games.length === 0 ||
  normal.games.length !== reversed.games.length
) {
  throw new Error("Серии должны иметь одинаковые карту, вариант и ненулевое число партий.");
}
const stats = {
  mapId: normal.mapId,
  mode: normal.mode,
  count: normal.games.length,
  normal: { wins: [0, 0], time: 0, equalArmy: 0, equalArmyAndAssets: 0 },
  reversed: { wins: [0, 0], time: 0, equalArmy: 0, equalArmyAndAssets: 0 },
  pairs: { firstWinsBoth: 0, secondWinsBoth: 0, player0WinsBoth: 0, player1WinsBoth: 0 },
};
function update(result, game) {
  result.wins[game.winner] += 1;
  if (!game.byTime) return;
  result.time += 1;
  if (game.scores[0] !== game.scores[1]) return;
  result.equalArmy += 1;
  if (game.assets[0] === game.assets[1]) result.equalArmyAndAssets += 1;
}
function validValues(values) {
  return (
    Array.isArray(values) &&
    values.length === 2 &&
    values.every((value) => Number.isSafeInteger(value) && value >= 0)
  );
}
function validGame(game) {
  return (
    game !== null &&
    typeof game === "object" &&
    Number.isSafeInteger(game.seed) &&
    game.seed > 0 &&
    typeof game.fingerprint === "string" &&
    /^[a-f0-9]{64}$/.test(game.fingerprint) &&
    [0, 1].includes(game.winner) &&
    typeof game.byTime === "boolean" &&
    validValues(game.scores) &&
    validValues(game.assets)
  );
}
const seeds = new Set();
for (const [index, a] of normal.games.entries()) {
  const b = reversed.games[index];
  if (
    !validGame(a) ||
    !validGame(b) ||
    seeds.has(a.seed) ||
    a.seed !== b.seed ||
    a.fingerprint !== b.fingerprint ||
    a.first !== 0 ||
    b.first !== 1
  ) {
    throw new Error(`Пара ${index}: разные или некорректные состояния, сиды, порядок или исходы.`);
  }
  seeds.add(a.seed);
  update(stats.normal, a);
  update(stats.reversed, b);
  if (a.winner === 0 && b.winner === 1) stats.pairs.firstWinsBoth += 1;
  else if (a.winner === 1 && b.winner === 0) stats.pairs.secondWinsBoth += 1;
  else if (a.winner === 0) stats.pairs.player0WinsBoth += 1;
  else stats.pairs.player1WinsBoth += 1;
}
process.stdout.write(`${JSON.stringify(stats)}\n`);
