import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chooseMapCommand } from "@homamru/core";
import type { GameState } from "@homamru/core";
import { expect, it } from "vitest";

it("восстанавливает оборону первого игрока в начале застав", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-sortie-fixture.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [script], { encoding: "utf8", timeout: 60_000 });
  expect(output.status).toBe(0);
  expect(output.stderr).toBe("");
  const state = JSON.parse(output.stdout) as GameState;
  expect(state.day).toBe(3);
  expect(state.currentPlayer).toBe(0);
  expect(state.battle).toBeNull();
  expect(state.heroes.find((hero) => hero.owner === 0)).toMatchObject({ id: "A", x: 5, y: 5 });
  expect(chooseMapCommand(state)).toEqual({ type: "endTurn", player: 0 });
}, 60_000);
