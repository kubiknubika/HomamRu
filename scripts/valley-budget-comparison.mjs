// Проверка и сводка восьми парных серий долины из JSON на stdin.
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8"));
const modes = ["original", "swapped"];
const orders = ["normal", "reversed"];
const versions = ["base", "candidate"];
const hashPattern = /^[a-f0-9]{64}$/;
const maps = {};
let canonicalSeeds;
for (const version of versions) {
  maps[version] = {};
  for (const mode of modes) {
    maps[version][mode] = {};
    for (const order of orders) {
      const series = input.series?.[version]?.[mode]?.[order];
      const hashes = input.fingerprints?.[version]?.[mode]?.[order];
      if (
        series?.mapId !== "open-valley" ||
        series.mode !== mode ||
        !Array.isArray(series.games) ||
        !series.games.length ||
        hashes?.mapId !== "open-valley" ||
        hashes.mode !== mode ||
        !Array.isArray(hashes.rows) ||
        hashes.rows.length !== series.games.length
      )
        throw new Error(`Некорректная серия ${version}/${mode}/${order}.`);
      const seen = new Set();
      const expectedFirst = order === "normal" ? 0 : 1;
      const games = new Map();
      for (const [index, game] of series.games.entries()) {
        const row = hashes.rows[index];
        if (
          !Number.isSafeInteger(game.seed) ||
          game.seed <= 0 ||
          seen.has(game.seed) ||
          game.first !== expectedFirst ||
          ![0, 1].includes(game.winner) ||
          !Number.isSafeInteger(game.day) ||
          game.day <= 0 ||
          typeof game.byTime !== "boolean" ||
          !hashPattern.test(game.fingerprint) ||
          row?.seed !== game.seed ||
          !hashPattern.test(row?.fingerprint)
        )
          throw new Error(`Некорректная партия ${version}/${mode}/${order}/${index}.`);
        seen.add(game.seed);
        games.set(game.seed, { game, normalized: row.fingerprint });
      }
      const seeds = [...seen].toSorted((a, b) => a - b);
      if (canonicalSeeds === undefined) canonicalSeeds = seeds;
      if (JSON.stringify(seeds) !== JSON.stringify(canonicalSeeds))
        throw new Error("Разные наборы сидов.");
      maps[version][mode][order] = games;
    }
  }
}
const summaries = Object.fromEntries(
  versions.map((v) => [
    v,
    {
      games: 0,
      turnWins: [0, 0],
      sideWins: [0, 0],
      firstWinsByStartingSide: [0, 0],
      deadlines: 0,
      days: [],
    },
  ]),
);
const newDeadlines = [],
  removedDeadlines = [];
let changedWinners = 0;
for (const mode of modes)
  for (const seed of canonicalSeeds) {
    const bn = maps.base[mode].normal.get(seed),
      br = maps.base[mode].reversed.get(seed);
    const cn = maps.candidate[mode].normal.get(seed),
      cr = maps.candidate[mode].reversed.get(seed);
    if (
      bn.game.fingerprint !== br.game.fingerprint ||
      cn.game.fingerprint !== cr.game.fingerprint ||
      [bn, br, cn, cr].some((pair) => pair.normalized !== bn.game.fingerprint)
    )
      throw new Error(`Несовпадение начальных состояний: ${mode}, сид ${seed}.`);
    for (const order of orders) {
      const b = maps.base[mode][order].get(seed).game;
      const c = maps.candidate[mode][order].get(seed).game;
      if (!b.byTime && c.byTime)
        newDeadlines.push({ mode, order, seed, baseDay: b.day, candidateDay: c.day });
      if (b.byTime && !c.byTime)
        removedDeadlines.push({ mode, order, seed, baseDay: b.day, candidateDay: c.day });
      if (b.winner !== c.winner) changedWinners++;
      for (const [version, game] of [
        ["base", b],
        ["candidate", c],
      ]) {
        const s = summaries[version];
        s.games++;
        s.turnWins[game.winner === game.first ? 0 : 1]++;
        s.sideWins[mode === "original" ? game.winner : 1 - game.winner]++;
        if (game.winner === game.first)
          s.firstWinsByStartingSide[mode === "original" ? game.first : 1 - game.first]++;
        if (game.byTime) s.deadlines++;
        s.days.push(game.day);
      }
    }
  }
for (const summary of Object.values(summaries)) {
  const days = summary.days.toSorted((a, b) => a - b),
    n = days.length;
  summary.meanDay = days.reduce((a, b) => a + b, 0) / n;
  summary.medianDay = (days[Math.floor((n - 1) / 2)] + days[Math.floor(n / 2)]) / 2;
  summary.p95Day = days[Math.ceil(n * 0.95) - 1];
  delete summary.days;
}
process.stdout.write(
  `${JSON.stringify({ seeds: canonicalSeeds, base: summaries.base, candidate: summaries.candidate, newDeadlines, removedDeadlines, changedWinners }, null, 2)}\n`,
);
