// Проверяет отпечаток полного исходного состояния независимым созданием партии.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createGame } from "@homamru/core";
import { expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

it("отпечатки охватывают все перестановки и полное начальное состояние", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-state-fingerprint.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [script, "three-frontiers", "1", "1"], {
    encoding: "utf8",
    timeout: 30_000,
  });
  expect(output.status).toBe(0);
  expect(output.stderr).toBe("");
  const result = JSON.parse(output.stdout);
  expect(result.rows).toHaveLength(6);
  expect(new Set(result.rows.map((item: { order: number[] }) => item.order.join(","))).size).toBe(
    6,
  );
  const map = loadRivalsMap("three-frontiers");
  const initial = createGame(
    { ...map, players: map.players.map((player) => ({ ...player, kind: "computer" })) },
    1,
    loadDefaults(),
  );
  if (!initial.ok) throw new Error(JSON.stringify(initial.errors));
  const expected = createHash("sha256").update(JSON.stringify(initial.state)).digest("hex");
  expect(
    result.rows.find((item: { order: number[] }) => item.order.join(",") === "0,1,2").fingerprint,
  ).toBe(expected);
});
