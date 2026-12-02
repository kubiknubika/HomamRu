// Парное сравнение четырёхсторонних серий и полных нормализованных отпечатков на stdin.
import { readFileSync } from "node:fs";
import { permutations, summarize } from "./multiplayer-balance-lib.mjs";

const input = JSON.parse(readFileSync(0, "utf8"));
const { mapId, firstSeed, seedCount } = input;
if (
  typeof mapId !== "string" ||
  !/^[a-z0-9-]+$/.test(mapId) ||
  ![firstSeed, seedCount, firstSeed + seedCount - 1].every((x) => Number.isSafeInteger(x) && x > 0)
)
  throw new Error("Неверная карта или диапазон.");
const key = (seed, order) => `${seed}:${order.join(",")}`;
const expected = new Set();
for (let seed = firstSeed; seed < firstSeed + seedCount; seed++)
  for (const order of permutations([0, 1, 2, 3])) expected.add(key(seed, order));
function rows(name, isHash) {
  const data = input[name];
  if (!Array.isArray(data) || data.length !== expected.size)
    throw new Error(`Неверное число строк ${name}.`);
  const result = new Map();
  for (const row of data) {
    if (
      !row ||
      !Number.isSafeInteger(row.seed) ||
      !Array.isArray(row.order) ||
      row.order.length !== 4 ||
      new Set(row.order).size !== 4 ||
      row.order.some((x) => !Number.isInteger(x) || x < 0 || x > 3)
    )
      throw new Error(`Неверная расстановка ${name}.`);
    const id = key(row.seed, row.order);
    if (!expected.has(id) || result.has(id))
      throw new Error(`Лишняя или дублированная пара ${name}: ${id}.`);
    if (isHash) {
      if (typeof row.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(row.fingerprint))
        throw new Error("Неверный отпечаток.");
    } else if (
      !Number.isInteger(row.winner) ||
      row.winner < 0 ||
      row.winner > 3 ||
      !Number.isSafeInteger(row.day) ||
      row.day <= 0 ||
      typeof row.byTime !== "boolean"
    )
      throw new Error(`Неверный исход ${name}.`);
    result.set(id, row);
  }
  return result;
}
const baseline = rows("baseline", false),
  candidate = rows("candidate", false),
  baseHashes = rows("baselineFingerprints", true),
  normHashes = rows("candidateNormalized", true);
const introduced = [],
  removed = [];
let changedWinners = 0;
for (const id of expected) {
  const b = baseline.get(id),
    c = candidate.get(id);
  if (baseHashes.get(id).fingerprint !== normHashes.get(id).fingerprint)
    throw new Error(`Начальные состояния не совпали: ${id}.`);
  if (!b.byTime && c.byTime)
    introduced.push({ seed: b.seed, order: b.order, baseDay: b.day, candidateDay: c.day });
  if (b.byTime && !c.byTime)
    removed.push({ seed: b.seed, order: b.order, baseDay: b.day, candidateDay: c.day });
  if (b.winner !== c.winner) changedWinners++;
}
function stats(map) {
  const games = [...map.values()],
    out = summarize(4, games),
    days = games.map((g) => g.day).toSorted((a, b) => a - b),
    n = days.length;
  return {
    ...out,
    medianDay: (days[Math.floor((n - 1) / 2)] + days[Math.floor(n / 2)]) / 2,
    p95Day: days[Math.ceil(n * 0.95) - 1],
    orderSpreadPercentagePoints:
      ((Math.max(...out.winsByOrder) - Math.min(...out.winsByOrder)) * 100) / n,
  };
}
process.stdout.write(
  `${JSON.stringify({ mapId, firstSeed, seedCount, baseline: stats(baseline), candidate: stats(candidate), newDeadlines: introduced, removedDeadlines: removed, changedWinners }, null, 2)}\n`,
);
