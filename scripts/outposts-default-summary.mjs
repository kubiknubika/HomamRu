// Сводка наблюдаемых партий в обычном порядке; ввод из JSON на stdin.
import { readFileSync } from "node:fs";
const input = JSON.parse(readFileSync(0, "utf8"));
const { firstSeed, seedCount } = input;
if (
  ![firstSeed, seedCount, firstSeed + seedCount - 1].every((x) => Number.isSafeInteger(x) && x > 0)
)
  throw new Error("Неверный диапазон.");
const expected = Array.from({ length: seedCount }, (_, i) => firstSeed + i),
  validHash = (h) => typeof h === "string" && /^[a-f0-9]{64}$/.test(h);
function rows(name, isHash) {
  const raw = input[name];
  if (!Array.isArray(raw) || raw.length !== seedCount)
    throw new Error(`Неверное число строк ${name}.`);
  const result = new Map();
  for (const r of raw) {
    if (!r || !expected.includes(r.seed) || result.has(r.seed))
      throw new Error(`Неверный или дублированный сид ${name}.`);
    if (isHash) {
      if (!validHash(r.fingerprint)) throw new Error("Неверный отпечаток.");
    } else if (
      JSON.stringify(r.order) !== "[0,1,2,3]" ||
      !Number.isInteger(r.winner) ||
      r.winner < 0 ||
      r.winner > 3 ||
      !Number.isSafeInteger(r.day) ||
      r.day <= 0 ||
      typeof r.byTime !== "boolean" ||
      !validHash(r.initialFingerprint) ||
      !Array.isArray(r.eliminated) ||
      !Array.isArray(r.battles) ||
      !Array.isArray(r.snapshots)
    )
      throw new Error(`Неверная партия ${name}.`);
    result.set(r.seed, r);
  }
  return result;
}
const base = rows("baseline", false),
  candidate = rows("candidate", false),
  baseHashes = rows("baselineHashes", true),
  candidateHashes = rows("candidateHashes", true),
  normalized = rows("candidateNormalized", true);
const newDeadlines = [],
  removedDeadlines = [];
let gained = 0,
  lost = 0,
  changedWinners = 0;
for (const seed of expected) {
  const b = base.get(seed),
    c = candidate.get(seed),
    bh = baseHashes.get(seed).fingerprint;
  if (
    b.initialFingerprint !== bh ||
    c.initialFingerprint !== candidateHashes.get(seed).fingerprint ||
    bh !== normalized.get(seed).fingerprint
  )
    throw new Error(`Несовпадение начального состояния ${seed}.`);
  if (!b.byTime && c.byTime) newDeadlines.push(seed);
  if (b.byTime && !c.byTime) removedDeadlines.push(seed);
  if (b.winner !== c.winner) changedWinners++;
  if (b.winner !== 0 && c.winner === 0) gained++;
  if (b.winner === 0 && c.winner !== 0) lost++;
}
function median(values) {
  if (!values.length) return null;
  const s = values.toSorted((a, b) => a - b),
    n = s.length;
  return (s[Math.floor((n - 1) / 2)] + s[Math.floor(n / 2)]) / 2;
}
function stats(map) {
  const games = [...map.values()],
    wins = [0, 0, 0, 0],
    eliminationDays = [],
    firstBattle = { attacker: 0, defender: 0, none: 0 };
  for (const g of games) {
    wins[g.winner]++;
    const eliminated = g.eliminated.filter((e) => e.player === 0);
    if (eliminated.length > 1 || eliminated.some((e) => !Number.isSafeInteger(e.day) || e.day <= 0))
      throw new Error("Неверное выбывание первого.");
    if (eliminated.length) eliminationDays.push(eliminated[0].day);
    const battle = g.battles.find((b) => b.attacker === 0 || b.defender === 0);
    if (!battle) firstBattle.none++;
    else if (battle.attacker === 0) firstBattle.attacker++;
    else firstBattle.defender++;
  }
  const snapshots = [8, 15, 29].map((day) => {
    const players = games.flatMap((g) =>
      g.snapshots.filter((s) => s.day === day).map((s) => s.players.find((p) => p.id === 0)),
    );
    if (
      players.some(
        (p) =>
          !p ||
          typeof p.eliminated !== "boolean" ||
          !Number.isFinite(p.mines) ||
          !Number.isFinite(p.army),
      ) ||
      players.length > games.length
    )
      throw new Error("Неверные срезы.");
    return {
      day,
      games: players.length,
      alive: players.filter((p) => !p.eliminated).length,
      meanMines: players.length ? players.reduce((a, p) => a + p.mines, 0) / players.length : null,
      meanArmy: players.length ? players.reduce((a, p) => a + p.army, 0) / players.length : null,
    };
  });
  return {
    games: games.length,
    wins,
    byTime: games.filter((g) => g.byTime).length,
    meanDay: games.reduce((a, g) => a + g.day, 0) / games.length,
    medianDay: median(games.map((g) => g.day)),
    eliminatedFirst: eliminationDays.length,
    medianEliminationDay: median(eliminationDays),
    firstBattle,
    snapshots,
  };
}
process.stdout.write(
  `${JSON.stringify({ firstSeed, seedCount, baseline: stats(base), candidate: stats(candidate), newDeadlines, removedDeadlines, firstWinFlips: { gained, lost }, changedWinners }, null, 2)}\n`,
);
