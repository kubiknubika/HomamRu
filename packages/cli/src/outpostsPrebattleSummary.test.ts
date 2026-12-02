import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const script = fileURLToPath(
  new URL("../../../scripts/outposts-prebattle-summary.mjs", import.meta.url),
);
const hash = "a".repeat(64);
const order = [0, 1, 2, 3];
const rotations = [0, 1, 2, 3].map((previousOwner) => ({
  day: 4,
  type: "townCaptured",
  townId: `o${previousOwner + 1}`,
  previousOwner,
  owner: (previousOwner + 3) % 4,
  fought: false,
}));
const battle = { day: 5, attacker: 0, defender: 3, outcome: "won", siege: false };
function input() {
  const games = [
    {
      seed: 1,
      order,
      winner: 1,
      day: 10,
      byTime: false,
      initialFingerprint: hash,
      battles: [battle],
      captures: rotations,
    },
    {
      seed: 2,
      order,
      winner: 0,
      day: 10,
      byTime: false,
      initialFingerprint: hash,
      battles: [battle],
      captures: rotations.map((x) => ({ ...x, day: 5 })),
    },
    {
      seed: 3,
      order,
      winner: 2,
      day: 121,
      byTime: true,
      initialFingerprint: hash,
      battles: [],
      captures: [],
    },
  ];
  const hashes = games.map((g) => ({ seed: g.seed, order, fingerprint: hash }));
  return {
    firstSeed: 1,
    seedCount: 3,
    baseline: games,
    candidate: structuredClone(games),
    baselineHashes: hashes,
    candidateHashes: hashes,
    candidateNormalized: hashes,
  };
}
function run(value: unknown) {
  return spawnSync(process.execPath, [script], { input: JSON.stringify(value), encoding: "utf8" });
}
it("считает только захваты строго до боя, роли победителя и партии без боя", () => {
  const output = run(input());
  expect(output.status).toBe(0);
  const summary = JSON.parse(output.stdout);
  expect(summary.baseline).toMatchObject({
    games: 3,
    withBattle: 2,
    withoutBattle: 1,
    capturedBeforeBattle: 1,
    firstTownLostBeforeBattle: 1,
    rotationBeforeBattle: 1,
    winners: { attacker: 1, defender: 0, others: 1 },
  });
  expect(summary.rows[0].baseline).toMatchObject({ preBattleCaptures: 4, rotationDay: 4 });
  expect(summary.rows[1].baseline).toMatchObject({ preBattleCaptures: 0, rotationDay: null });
  expect(summary.rows[2].baseline.firstBattle).toBeNull();
});
it("не принимает непарные сиды, неверные отпечатки и недостоверный порядок событий", () => {
  const a = input();
  const firstCandidate = a.candidate[0];
  if (!firstCandidate) throw new Error("Нет партии");
  firstCandidate.seed = 2;
  expect(run(a).status).not.toBe(0);
  const b = input();
  const firstHash = b.candidateNormalized[0];
  if (!firstHash) throw new Error("Нет отпечатка");
  firstHash.fingerprint = "b".repeat(64);
  expect(run(b).status).not.toBe(0);
  const c = input();
  const firstBaseline = c.baseline[0];
  if (!firstBaseline) throw new Error("Нет партии");
  firstBaseline.battles = [battle, { ...battle, day: 4 }];
  expect(run(c).status).not.toBe(0);
});
