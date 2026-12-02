import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { expect, it } from "vitest";

const script = fileURLToPath(
  new URL("../../../scripts/outposts-home-counterfactual.mjs", import.meta.url),
);
const snapshot = gunzipSync(
  readFileSync(
    new URL("../../../docs/analysis/outposts-choke-before-departure.json.gz", import.meta.url),
  ),
).toString();
it("повторяет обычную игру и разово пробует законный конец хода до выхода", () => {
  const result = spawnSync(process.execPath, [script], {
    input: snapshot,
    encoding: "utf8",
    timeout: 60_000,
  });
  expect(result.status).toBe(0);
  const data = JSON.parse(result.stdout);
  expect(data.originalCommand).toEqual({
    type: "moveHero",
    player: 0,
    heroId: "A",
    path: ["E", "E", "E", "E"],
  });
  expect(data.forcedCommand).toEqual({ type: "endTurn", player: 0 });
  expect(data.ordinary.finalFingerprint).toBe(
    "9d79ba9aada14bd4b0b8c65a72ef270a20c1ab3989b46d4d78d260044b365386",
  );
  expect(data.ordinary.result).toEqual({ winner: 2, day: 60, byTime: false });
  expect(data.ordinary.firstTownLoss).toMatchObject({ day: 12, townId: "o1", previousOwner: 0 });
  expect(data.forced.firstHeroMove).toMatchObject({ day: 10, from: { x: 5, y: 5 } });
  expect(data.forced.result.winner).toBeGreaterThanOrEqual(0);
  expect(data.forced.finalFingerprint).toMatch(/^[a-f0-9]{64}$/);
}, 75_000);

it("многодневный разовый контрфакт завершает только заданные ходы и сохраняет исходы", () => {
  const waitScript = fileURLToPath(
    new URL("../../../scripts/outposts-wait-counterfactual.mjs", import.meta.url),
  );
  for (const count of [3, 4]) {
    const result = spawnSync(process.execPath, [waitScript, String(count)], {
      input: snapshot,
      encoding: "utf8",
      timeout: 60_000,
    });
    expect(result.status).toBe(0);
    const data = JSON.parse(result.stdout);
    expect(data.completed).toBe(true);
    expect(data.forcedDays).toEqual(count === 3 ? [9, 10, 11] : [9, 10, 11, 12]);
    expect(data.firstTownLoss.day).toBe(count === 3 ? 12 : 13);
    expect(data.result).toEqual({ winner: 1, day: 121, byTime: true });
  }
}, 75_000);
