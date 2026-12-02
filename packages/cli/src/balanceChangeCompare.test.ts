// Диагностика изменений должна различать исчезнувшие и возникшие исходы по сроку.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const compare = fileURLToPath(
  new URL("../../../scripts/balance-change-compare.mjs", import.meta.url),
);
const seriesScript = fileURLToPath(
  new URL("../../../scripts/balance-order-series.mjs", import.meta.url),
);
const fingerprint = "a".repeat(64);
const game = (seed: number, byTime: boolean, winner = 0) => ({
  seed,
  fingerprint,
  first: 0,
  byTime,
  winner,
});
const series = (games: ReturnType<typeof game>[]) => ({
  mapId: "open-valley",
  mode: "original",
  games,
});

function compareSeries(before: unknown, after: unknown) {
  const dir = mkdtempSync(join(tmpdir(), "homam-change-compare-"));
  try {
    const a = join(dir, "before.json");
    const b = join(dir, "after.json");
    writeFileSync(a, JSON.stringify(before));
    writeFileSync(b, JSON.stringify(after));
    return spawnSync(process.execPath, [compare, a, b], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("парное сравнение изменения ИИ", () => {
  it("сравнивает настоящую серию с ней же", () => {
    const result = spawnSync(
      process.execPath,
      [seriesScript, "open-valley", "original", "1", "2"],
      {
        encoding: "utf8",
      },
    );
    expect(result.status).toBe(0);
    const source = JSON.parse(result.stdout);
    const comparison = compareSeries(source, source);
    expect(comparison.status).toBe(0);
    const output = JSON.parse(comparison.stdout);
    expect(output.deadline.introduced).toEqual([]);
    expect(output.deadline.resolved).toEqual([]);
    expect(output.winnerChanged).toEqual([]);
    expect(output.deadline.unchangedBeforeTime).toEqual([1, 2]);
  }, 30_000);

  it("находит и новые, и устранённые сроки, даже если их общее число не изменилось", () => {
    const result = compareSeries(
      series([game(1, false), game(2, true), game(3, true), game(4, false)]),
      series([game(1, true, 1), game(2, false), game(3, true), game(4, false, 1)]),
    );
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      mapId: "open-valley",
      mode: "original",
      count: 4,
      first: 0,
      deadline: { introduced: [1], resolved: [2], unchangedByTime: [3], unchangedBeforeTime: [4] },
      winnerChanged: [1, 4],
    });
  });

  it("не сравнивает разные состояния, сиды, очередь, карты и некорректные результаты", () => {
    const source = series([game(1, false), game(2, true)]);
    const variants = [
      { ...source, mapId: "two-passes" },
      { ...source, mode: "swapped" },
      series([game(2, false), game(1, true)]),
      series([{ ...game(1, false), fingerprint: "b".repeat(64) }, game(2, true)]),
      series([{ ...game(1, false), first: 1 }, game(2, true)]),
      series([game(1, false), { ...game(2, true), first: 1 }]),
      series([game(1, false), game(1, true)]),
      { ...source, games: [{ ...game(1, false), byTime: null }, game(2, true)] },
      { ...source, games: [{ ...game(1, false), winner: null }, game(2, true)] },
      series([]),
    ];
    for (const variant of variants) expect(compareSeries(source, variant).status).not.toBe(0);
    expect(compareSeries(series([]), series([])).status).not.toBe(0);
    expect(
      compareSeries(
        series([game(1, false), game(1, true)]),
        series([game(1, false), game(1, true)]),
      ).status,
    ).not.toBe(0);
  });

  it("принимает одинаковую обратную очередь, но не сравнивает её с обычной", () => {
    const reverse = series([{ ...game(1, false), first: 1 }]);
    const result = compareSeries(reverse, reverse);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).first).toBe(1);
    expect(compareSeries(series([game(1, false)]), reverse).status).not.toBe(0);
  });
});
