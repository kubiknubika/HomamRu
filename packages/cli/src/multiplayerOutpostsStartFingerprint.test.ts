import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("нормализация стартовых клеток сохраняет отпечатки 24 начальных состояний", () => {
  const normalized = fileURLToPath(
    new URL("../../../scripts/multiplayer-outposts-start-fingerprint.mjs", import.meta.url),
  );
  const original = fileURLToPath(
    new URL("../../../scripts/multiplayer-state-fingerprint.mjs", import.meta.url),
  );
  const a = spawnSync(process.execPath, [normalized, "1", "1"], {
    encoding: "utf8",
    timeout: 30_000,
  });
  const b = spawnSync(process.execPath, [original, "four-outposts", "1", "1"], {
    encoding: "utf8",
    timeout: 30_000,
  });
  expect(a.status).toBe(0);
  expect(a.stderr).toBe("");
  expect(b.status).toBe(0);
  expect(b.stderr).toBe("");
  const result = JSON.parse(a.stdout) as {
    rows: { seed: number; order: number[]; fingerprint: string }[];
  };
  const control = JSON.parse(b.stdout) as {
    rows: { seed: number; order: number[]; fingerprint: string }[];
  };
  expect(result.rows).toHaveLength(24);
  expect(result.rows).toEqual(control.rows);
  expect(spawnSync(process.execPath, [normalized, "1", "0"], { encoding: "utf8" }).status).not.toBe(
    0,
  );
}, 40_000);
