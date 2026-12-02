// Выбор карты в консольной диагностике не должен ломать прежний режим.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const cli = fileURLToPath(new URL("./main.ts", import.meta.url));

function run(...args: string[]) {
  return spawnSync(process.execPath, [cli, "--balance-study", ...args], { encoding: "utf8" });
}

describe("выбор карты для диагностики баланса", () => {
  it("запускает указанную карту и сохраняет старый вариант по умолчанию", () => {
    const chosen = run("original", "1", "1", "open-valley");
    expect(chosen.stderr).toBe("");
    expect(chosen.status).toBe(0);
    expect(chosen.stdout).toContain("Баланс original: 1 партий, сиды 1–1");
    expect(chosen.stdout).toContain("Карта: Открытая долина (open-valley)");
    const original = run("original", "1", "1");
    expect(original.stderr).toBe("");
    expect(original.status).toBe(0);
    expect(original.stdout).toContain("Баланс original: 1 партий, сиды 1–1");
    expect(original.stdout).toContain("Карта: Четыре края (four-corners)");
    expect(chosen.stdout).not.toBe(original.stdout);
  }, 30_000);

  it("пишет название выбранной карты в подробную трассу", () => {
    const trace = fileURLToPath(new URL("../../../scripts/balance-trace.mjs", import.meta.url));
    const result = spawnSync(process.execPath, [trace, "original", "1", "open-valley"], {
      encoding: "utf8",
      maxBuffer: 5_000_000,
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const parsed: { mapId: string; mode: string; seed: number; problems: unknown[] } = JSON.parse(
      result.stdout,
    );
    expect(parsed.mapId).toBe("open-valley");
    expect(parsed.mode).toBe("original");
    expect(parsed.seed).toBe(1);
    expect(parsed.problems).toEqual([]);
  }, 30_000);

  it("не принимает путь вместо имени карты", () => {
    const invalid = run("original", "1", "1", "../four-corners");
    expect(invalid.status).not.toBe(0);
    expect(invalid.stdout).toContain("Использование");
  });
});
