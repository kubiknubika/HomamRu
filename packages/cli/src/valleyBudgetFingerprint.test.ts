import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it.each(["original", "swapped"] as const)(
  "нормализация %s сохраняет исходные полные отпечатки",
  (mode) => {
    const normalized = fileURLToPath(
      new URL("../../../scripts/valley-budget-fingerprint.mjs", import.meta.url),
    );
    const series = fileURLToPath(
      new URL("../../../scripts/balance-order-series.mjs", import.meta.url),
    );
    const a = spawnSync(process.execPath, [normalized, mode, "10001", "1"], {
      encoding: "utf8",
      timeout: 30000,
    });
    const b = spawnSync(process.execPath, [series, "open-valley", mode, "10001", "1"], {
      encoding: "utf8",
      timeout: 30000,
    });
    expect(a.status).toBe(0);
    expect(a.stderr).toBe("");
    expect(b.status).toBe(0);
    expect(b.stderr).toBe("");
    const x = JSON.parse(a.stdout) as { rows: { seed: number; fingerprint: string }[] };
    const y = JSON.parse(b.stdout) as { games: { seed: number; fingerprint: string }[] };
    expect(x.rows).toHaveLength(1);
    expect(x.rows[0]?.seed).toBe(y.games[0]?.seed);
    const saved = JSON.parse(
      readFileSync(
        new URL("../../../docs/analysis/valley-budget-holdout-results.json", import.meta.url),
        "utf8",
      ),
    ) as { series: { base: Record<string, { normal: { games: { fingerprint: string }[] } }> } };
    expect(x.rows[0]?.fingerprint).toBe(saved.series.base[mode]?.normal.games[0]?.fingerprint);
    expect(x.rows[0]?.fingerprint).not.toBe(y.games[0]?.fingerprint);
  },
  40000,
);

it("отвергает неверные входные данные", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/valley-budget-fingerprint.mjs", import.meta.url),
  );
  expect(
    spawnSync(process.execPath, [script, "original", "1", "0"], { encoding: "utf8" }).status,
  ).not.toBe(0);
  expect(
    spawnSync(process.execPath, [script, "horizontal", "1", "1"], { encoding: "utf8" }).status,
  ).not.toBe(0);
}, 30000);
