// Неполные и повторённые данные не должны выглядеть как честное парное сравнение.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const compare = fileURLToPath(
  new URL("../../../scripts/balance-order-compare.mjs", import.meta.url),
);

describe("проверка входных данных сравнения очереди", () => {
  it("не принимает пустые, повторённые и повреждённые партии сравнения очереди", () => {
    const folder = mkdtempSync(join(tmpdir(), "homam-order-invalid-"));
    try {
      const a = join(folder, "a.json");
      const b = join(folder, "b.json");
      const game = {
        seed: 1,
        fingerprint: "a".repeat(64),
        first: 0,
        winner: 0,
        byTime: false,
        scores: [5, 4],
        assets: [2, 2],
      };
      const normal = { mapId: "test", mode: "original", games: [game] };
      const reversed = { ...normal, games: [{ ...game, first: 1 }] };
      const run = (left: unknown, right: unknown) => {
        writeFileSync(a, JSON.stringify(left));
        writeFileSync(b, JSON.stringify(right));
        return spawnSync(process.execPath, [compare, a, b], { encoding: "utf8" });
      };
      expect(run(normal, reversed).status).toBe(0);
      const invalid = [
        [
          { ...normal, games: [] },
          { ...reversed, games: [] },
        ],
        [
          { ...normal, games: [game, game] },
          { ...reversed, games: [reversed.games[0], reversed.games[0]] },
        ],
        [
          { ...normal, mapId: null },
          { ...reversed, mapId: null },
        ],
        [
          { ...normal, mode: null },
          { ...reversed, mode: null },
        ],
        [
          { ...normal, games: [{ ...game, fingerprint: "same" }] },
          { ...reversed, games: [{ ...reversed.games[0], fingerprint: "same" }] },
        ],
        [
          { ...normal, games: [{ ...game, seed: 0 }] },
          { ...reversed, games: [{ ...reversed.games[0], seed: 0 }] },
        ],
        [normal, { ...reversed, games: [{ ...reversed.games[0], byTime: null }] }],
        [normal, { ...reversed, games: [{ ...reversed.games[0], scores: [5] }] }],
        [normal, { ...reversed, games: [{ ...reversed.games[0], assets: [-1, 2] }] }],
        [normal, { ...reversed, games: [{ ...reversed.games[0], winner: null }] }],
        [normal, { ...reversed, games: [null] }],
      ];
      for (const [left, right] of invalid) expect(run(left, right).status).not.toBe(0);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
