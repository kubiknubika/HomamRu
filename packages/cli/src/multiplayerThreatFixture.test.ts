import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chooseMapCommand } from "@homamru/core";
import type { GameState } from "@homamru/core";
import { expect, it } from "vitest";

it("восстанавливает исходное положение двух угроз и команду обороны", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-threat-fixture.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [script], { encoding: "utf8", timeout: 60_000 });
  expect(output.status).toBe(0);
  expect(output.stderr).toBe("");
  expect(createHash("sha256").update(output.stdout).digest("hex")).toBe(
    "89e07dfbdfcd12d116bbe1c2add45a065f78b6527206435482037324c7038553",
  );
  const state = JSON.parse(output.stdout) as GameState;
  expect(state.day).toBe(10);
  expect(state.currentPlayer).toBe(2);
  expect(chooseMapCommand(state)).toEqual({ type: "endTurn", player: 2 });
}, 75_000);
