import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

function run(input: unknown) {
  const script = fileURLToPath(
    new URL("../../../scripts/valley-budget-comparison.mjs", import.meta.url),
  );
  return spawnSync(process.execPath, [script], {
    input: JSON.stringify(input),
    encoding: "utf8",
    timeout: 30000,
  });
}
const hash = "a".repeat(64);
const candidateHash = "b".repeat(64);
function games(mode: string, first: number, candidate: boolean) {
  return {
    mapId: "open-valley",
    mode,
    games: [1, 2].map((seed) => ({
      seed,
      first,
      winner: candidate ? 1 - first : first,
      day: candidate && seed === 1 ? 121 : 20,
      byTime: candidate && seed === 1,
      fingerprint: candidate ? candidateHash : hash,
    })),
  };
}
function fingerprints(mode: string) {
  return { mapId: "open-valley", mode, rows: [1, 2].map((seed) => ({ seed, fingerprint: hash })) };
}
function series(candidate: boolean) {
  return {
    original: {
      normal: games("original", 0, candidate),
      reversed: games("original", 1, candidate),
    },
    swapped: { normal: games("swapped", 0, candidate), reversed: games("swapped", 1, candidate) },
  };
}
function hashes() {
  return {
    original: { normal: fingerprints("original"), reversed: fingerprints("original") },
    swapped: { normal: fingerprints("swapped"), reversed: fingerprints("swapped") },
  };
}
function fixture() {
  return {
    series: { base: series(false), candidate: series(true) },
    fingerprints: { base: hashes(), candidate: hashes() },
  };
}

it("считает победы по очереди и позициям, длительности и отдельные новые сроки", () => {
  const output = run(fixture());
  expect(output.status).toBe(0);
  expect(output.stderr).toBe("");
  const result = JSON.parse(output.stdout) as {
    base: { turnWins: number[]; meanDay: number };
    candidate: { turnWins: number[]; sideWins: number[]; medianDay: number; p95Day: number };
    newDeadlines: unknown[];
    removedDeadlines: unknown[];
    changedWinners: number;
  };
  expect(result.base.turnWins).toEqual([8, 0]);
  expect(result.candidate.turnWins).toEqual([0, 8]);
  expect(result.candidate.sideWins).toEqual([4, 4]);
  expect(result.base.meanDay).toBe(20);
  expect(result.candidate.medianDay).toBe(70.5);
  expect(result.candidate.p95Day).toBe(121);
  expect(result.newDeadlines).toHaveLength(4);
  expect(result.removedDeadlines).toHaveLength(0);
  expect(result.changedWinners).toBe(8);
});

it("отвергает изменённые отпечатки, пары, очереди и дубликаты сидов", () => {
  const broken = fixture();
  const row = broken.fingerprints.candidate.original.normal.rows[0];
  if (!row) throw new Error("Нет строки");
  row.fingerprint = "c".repeat(64);
  expect(run(broken).status).not.toBe(0);
  const changed = fixture();
  const game = changed.series.candidate.original.reversed.games[0];
  if (!game) throw new Error("Нет партии");
  game.first = 0;
  expect(run(changed).status).not.toBe(0);
  const duplicate = fixture();
  const duplicateGame = duplicate.series.base.original.normal.games[1];
  if (!duplicateGame) throw new Error("Нет партии");
  duplicateGame.seed = 1;
  expect(run(duplicate).status).not.toBe(0);
});
