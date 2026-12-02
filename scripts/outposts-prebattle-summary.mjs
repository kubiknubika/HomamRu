// Описательная сводка событий строго до первого боя: JSON парных трасс на stdin.
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8"));
const { firstSeed, seedCount } = input;
if (
  ![firstSeed, seedCount, firstSeed + seedCount - 1].every((x) => Number.isSafeInteger(x) && x > 0)
)
  throw new Error("Неверный диапазон сидов.");
const order = [0, 1, 2, 3],
  isOwner = (x) => Number.isInteger(x) && x >= 0 && x < 4;
const validHash = (x) => typeof x === "string" && /^[0-9a-f]{64}$/.test(x);
function read(name, hash) {
  const rows = input[name];
  if (!Array.isArray(rows) || rows.length !== seedCount)
    throw new Error(`Неверное число строк ${name}`);
  const result = new Map();
  for (const r of rows) {
    if (
      !r ||
      !Number.isSafeInteger(r.seed) ||
      r.seed < firstSeed ||
      r.seed >= firstSeed + seedCount ||
      result.has(r.seed) ||
      JSON.stringify(r.order) !== JSON.stringify(order)
    )
      throw new Error(`Неверная пара ${name}`);
    if (hash) {
      if (!validHash(r.fingerprint)) throw new Error(`Неверный отпечаток ${name}`);
    } else {
      if (
        !isOwner(r.winner) ||
        !Number.isSafeInteger(r.day) ||
        r.day < 1 ||
        typeof r.byTime !== "boolean" ||
        !validHash(r.initialFingerprint) ||
        !Array.isArray(r.battles) ||
        !Array.isArray(r.captures)
      )
        throw new Error(`Неверная игра ${name}`);
      for (const [key, events] of [
        ["battle", r.battles],
        ["capture", r.captures],
      ]) {
        let last = 0;
        for (const e of events) {
          if (!e || !Number.isSafeInteger(e.day) || e.day < last || e.day > r.day)
            throw new Error(`Неверный порядок ${key}`);
          last = e.day;
          if (
            key === "battle" &&
            (!isOwner(e.attacker) ||
              !isOwner(e.defender) ||
              e.attacker === e.defender ||
              typeof e.siege !== "boolean" ||
              !["won", "lost"].includes(e.outcome))
          )
            throw new Error("Неверный бой");
          if (
            key === "capture" &&
            (e.type !== "townCaptured" ||
              !isOwner(e.owner) ||
              !isOwner(e.previousOwner) ||
              e.owner === e.previousOwner ||
              typeof e.townId !== "string" ||
              typeof e.fought !== "boolean")
          )
            throw new Error("Неверный захват");
        }
      }
    }
    result.set(r.seed, r);
  }
  return result;
}
const base = read("baseline", false),
  candidate = read("candidate", false);
const bh = read("baselineHashes", true),
  ch = read("candidateHashes", true),
  nh = read("candidateNormalized", true);
function facts(g) {
  const first = g.battles[0] ?? null;
  if (!first)
    return {
      firstBattle: null,
      preBattleCaptures: null,
      firstTownLost: null,
      rotationDay: null,
      winnerRole: null,
    };
  // Дни не задают порядок между разными списками событий в одном дне.
  const captures = g.captures.filter((c) => c.day < first.day);
  let rotationDay = null;
  for (const day of new Set(captures.map((c) => c.day))) {
    const group = captures.filter((c) => c.day === day);
    if (
      group.length === 4 &&
      group.every((c) => !c.fought) &&
      new Set(group.map((c) => c.previousOwner)).size === 4 &&
      new Set(group.map((c) => c.owner)).size === 4 &&
      new Set(group.map((c) => c.townId)).size === 4
    ) {
      rotationDay = day;
      break;
    }
  }
  return {
    firstBattle: first,
    preBattleCaptures: captures.length,
    firstTownLost: captures.some((c) => c.townId === "o1" && c.previousOwner === 0),
    rotationDay,
    winnerRole:
      g.winner === first.attacker
        ? "attacker"
        : g.winner === first.defender
          ? "defender"
          : "others",
  };
}
const rows = [];
for (let seed = firstSeed; seed < firstSeed + seedCount; seed++) {
  const b = base.get(seed),
    c = candidate.get(seed);
  if (
    b.initialFingerprint !== bh.get(seed).fingerprint ||
    c.initialFingerprint !== ch.get(seed).fingerprint ||
    bh.get(seed).fingerprint !== nh.get(seed).fingerprint
  )
    throw new Error(`Разные стартовые состояния: ${seed}`);
  rows.push({ seed, baseline: facts(b), candidate: facts(c) });
}
function summarize(key) {
  const all = rows.map((r) => r[key]),
    fighting = all.filter((r) => r.firstBattle !== null);
  const days = fighting.map((r) => r.firstBattle.day);
  return {
    games: all.length,
    withBattle: fighting.length,
    withoutBattle: all.length - fighting.length,
    firstBattleDay: days.length ? { min: Math.min(...days), max: Math.max(...days) } : null,
    capturedBeforeBattle: fighting.filter((r) => r.preBattleCaptures > 0).length,
    firstTownLostBeforeBattle: fighting.filter((r) => r.firstTownLost).length,
    rotationBeforeBattle: fighting.filter((r) => r.rotationDay !== null).length,
    winners: Object.fromEntries(
      ["attacker", "defender", "others"].map((role) => [
        role,
        fighting.filter((r) => r.winnerRole === role).length,
      ]),
    ),
  };
}
process.stdout.write(
  `${JSON.stringify({ firstSeed, seedCount, baseline: summarize("baseline"), candidate: summarize("candidate"), rows }, null, 2)}\n`,
);
