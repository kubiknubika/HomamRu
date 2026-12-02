// Контроль очереди на пробной карте, а не доказательство баланса против человека.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const study = fileURLToPath(new URL("../../../scripts/balance-order-study.mjs", import.meta.url));

describe("очередь на пробных картах", () => {
  it("open-valley: обе очереди без грубого перекоса на 30 сидах", () => {
    const result = spawnSync(process.execPath, [study, "open-valley", "1", "30"], {
      encoding: "utf8",
      maxBuffer: 50_000_000,
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output.assessment.symmetryProblems).toEqual([]);
    expect(output.assessment.turnWins.reduce((a: number, b: number) => a + b)).toBe(120);
    expect(output.assessment.turnImbalance).toBe(false);
  }, 180_000);

  it("long-detour: обе расстановки и очереди без грубого перекоса и исходов по сроку на 30 сидах", () => {
    const result = spawnSync(process.execPath, [study, "long-detour", "1", "30"], {
      encoding: "utf8",
      maxBuffer: 50_000_000,
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output.assessment.symmetryProblems).toEqual([]);
    expect(output.assessment.imbalance).toBe(false);
    expect(output.assessment.turnImbalance).toBe(false);
    expect(output.assessment.turnWins.reduce((a: number, b: number) => a + b)).toBe(120);
    for (const mode of ["original", "swapped"]) {
      expect(output.comparisons[mode].normal.time).toBe(0);
      expect(output.comparisons[mode].reversed.time).toBe(0);
    }
  }, 180_000);
});
