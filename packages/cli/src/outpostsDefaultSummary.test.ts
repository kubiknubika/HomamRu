import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
const script = fileURLToPath(
  new URL("../../../scripts/outposts-default-summary.mjs", import.meta.url),
);
function run(value: unknown) {
  return spawnSync(process.execPath, [script], { input: JSON.stringify(value), encoding: "utf8" });
}
function fixture() {
  const hash = "a".repeat(64),
    changed = "b".repeat(64),
    order = [0, 1, 2, 3];
  const one = (seed: number, candidate: boolean) => ({
    seed,
    order,
    winner: candidate ? 1 : 0,
    day: candidate ? 121 : 20,
    byTime: candidate,
    initialFingerprint: candidate ? changed : hash,
    eliminated: candidate ? [{ day: 10, player: 0 }] : [],
    battles: [{ day: 5, attacker: 0, defender: 3 }],
    snapshots: [{ day: 8, players: [{ id: 0, eliminated: false, mines: 2, army: 100 }] }],
  });
  return {
    firstSeed: 1,
    seedCount: 2,
    baseline: [one(1, false), one(2, false)],
    candidate: [one(1, true), one(2, true)],
    baselineHashes: [1, 2].map((seed) => ({ seed, fingerprint: hash })),
    candidateHashes: [1, 2].map((seed) => ({ seed, fingerprint: changed })),
    candidateNormalized: [1, 2].map((seed) => ({ seed, fingerprint: hash })),
  };
}
it("считает победы, выбывания, сроки и наблюдаемые срезы", () => {
  const out = run(fixture());
  expect(out.status).toBe(0);
  expect(out.stderr).toBe("");
  const v = JSON.parse(out.stdout) as {
    baseline: { wins: number[]; snapshots: { day: number; games: number; meanMines: number }[] };
    candidate: {
      wins: number[];
      eliminatedFirst: number;
      medianEliminationDay: number;
      firstBattle: { attacker: number };
    };
    newDeadlines: number[];
    removedDeadlines: number[];
    firstWinFlips: { gained: number; lost: number };
  };
  expect(v.baseline.wins).toEqual([2, 0, 0, 0]);
  expect(v.candidate.wins).toEqual([0, 2, 0, 0]);
  expect(v.candidate.eliminatedFirst).toBe(2);
  expect(v.candidate.medianEliminationDay).toBe(10);
  expect(v.candidate.firstBattle.attacker).toBe(2);
  expect(v.baseline.snapshots[0]).toMatchObject({ day: 8, games: 2, meanMines: 2 });
  expect(v.newDeadlines).toEqual([1, 2]);
  expect(v.removedDeadlines).toEqual([]);
  expect(v.firstWinFlips).toEqual({ gained: 0, lost: 2 });
});
it("не принимает несовпадающие состояния, повторы и отсутствующие партии", () => {
  const bad = fixture();
  const h = bad.candidateNormalized[0];
  if (!h) throw new Error();
  h.fingerprint = "c".repeat(64);
  expect(run(bad).status).not.toBe(0);
  const duplicate = fixture();
  duplicate.baseline[1] = duplicate.baseline[0] as (typeof duplicate.baseline)[number];
  expect(run(duplicate).status).not.toBe(0);
  const missing = fixture();
  missing.candidate.pop();
  expect(run(missing).status).not.toBe(0);
});
