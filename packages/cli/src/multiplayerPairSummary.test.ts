import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const script = fileURLToPath(
  new URL("../../../scripts/multiplayer-pair-summary.mjs", import.meta.url),
);
function run(input: unknown) {
  return spawnSync(process.execPath, [script], { input: JSON.stringify(input), encoding: "utf8" });
}
function permutations(values: number[]): number[][] {
  return values.length === 0
    ? [[]]
    : values.flatMap((v, i) =>
        permutations(values.filter((_, j) => j !== i)).map((rest) => [v, ...rest]),
      );
}
function fixture() {
  const orders = permutations([0, 1, 2, 3]);
  const baseline = orders.map((order) => ({ seed: 1, order, winner: 0, day: 20, byTime: false }));
  const candidate = baseline.map((game, index) => ({
    ...game,
    winner: 1,
    day: index === 0 ? 121 : 30,
    byTime: index === 0,
  }));
  const fingerprints = orders.map((order) => ({ seed: 1, order, fingerprint: "a".repeat(64) }));
  return {
    mapId: "four-outposts",
    firstSeed: 1,
    seedCount: 1,
    baseline,
    candidate,
    baselineFingerprints: fingerprints,
    candidateNormalized: fingerprints.map((row) => ({ ...row })),
  };
}
it("считает очереди, стороны, сроки и длительность 24 пар", () => {
  const result = run(fixture());
  expect(result.status).toBe(0);
  const summary = JSON.parse(result.stdout) as {
    baseline: { winsByOrder: number[]; winsBySide: number[]; medianDay: number };
    candidate: { winsByOrder: number[]; medianDay: number };
    newDeadlines: unknown[];
    removedDeadlines: unknown[];
    changedWinners: number;
  };
  expect(summary.baseline.winsByOrder).toEqual([24, 0, 0, 0]);
  expect(summary.baseline.winsBySide).toEqual([6, 6, 6, 6]);
  expect(summary.candidate.winsByOrder).toEqual([0, 24, 0, 0]);
  expect(summary.baseline.medianDay).toBe(20);
  expect(summary.candidate.medianDay).toBe(30);
  expect(summary.newDeadlines).toHaveLength(1);
  expect(summary.removedDeadlines).toHaveLength(0);
  expect(summary.changedWinners).toBe(24);
});
it("отвергает повреждённые пары, дубли, отпечатки и неполные наборы", () => {
  const wrong = fixture();
  const row = wrong.candidateNormalized[0];
  if (!row) throw new Error("нет строки");
  row.fingerprint = "b".repeat(64);
  expect(run(wrong).status).not.toBe(0);
  const duplicate = fixture();
  duplicate.baseline[1] = duplicate.baseline[0] as (typeof duplicate.baseline)[number];
  expect(run(duplicate).status).not.toBe(0);
  const missing = fixture();
  missing.candidate.pop();
  expect(run(missing).status).not.toBe(0);
});
