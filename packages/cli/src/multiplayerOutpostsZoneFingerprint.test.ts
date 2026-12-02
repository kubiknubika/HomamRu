import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("для исходной карты нормализация сохраняет полный отпечаток каждой перестановки", () => {
  const normalized = fileURLToPath(
    new URL("../../../scripts/multiplayer-outposts-zone-fingerprint.mjs", import.meta.url),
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
  const rows = JSON.parse(a.stdout).rows as {
    seed: number;
    order: number[];
    fingerprint: string;
  }[];
  const control = JSON.parse(b.stdout).rows as {
    seed: number;
    order: number[];
    fingerprint: string;
  }[];
  expect(rows).toHaveLength(24);
  expect(rows).toEqual(control);
});
