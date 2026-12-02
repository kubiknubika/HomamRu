// Грубые регрессии крайних перекосов на трёх сидовых группах.
// Это не доказательство баланса и не требование равного числа побед.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("на заставах каждый номер очереди побеждает, но не доминирует сверх двух третей", () => {
  const runner = fileURLToPath(
    new URL("../../../scripts/multiplayer-balance.mjs", import.meta.url),
  );
  const run = spawnSync(process.execPath, [runner, "four-outposts", "1", "3"], {
    encoding: "utf8",
    timeout: 300_000,
  });
  expect(run.status).toBe(0);
  expect(run.stderr).toBe("");
  const result = JSON.parse(run.stdout);
  expect(result.failures).toEqual([]);
  expect(result.unfinished).toEqual([]);
  expect(result.games).toHaveLength(72);
  const wins = result.summary.winsByOrder as number[];
  expect(wins).toHaveLength(4);
  expect(wins.every((count) => count > 0)).toBe(true);
  // Ни один номер очереди не должен выигрывать больше двух третей партий.
  expect(wins.every((count) => count * 3 <= result.games.length * 2)).toBe(true);
}, 360_000);
