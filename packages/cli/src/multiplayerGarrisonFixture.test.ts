// Снятое состояние и доигрывание проверяются отдельно от опытного правила.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chooseMapCommand, playComputerGame } from "@homamru/core";
import type { GameState } from "@homamru/core";
import { expect, it } from "vitest";

it("доигрывает восстановленное состояние и правильно считает события", () => {
  const fixture = fileURLToPath(
    new URL("../../../scripts/multiplayer-garrison-fixture.mjs", import.meta.url),
  );
  const continuation = fileURLToPath(
    new URL("../../../scripts/multiplayer-garrison-continuation.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [fixture], { encoding: "utf8", timeout: 60_000 });
  expect(output.status).toBe(0);
  expect(output.stderr).toBe("");
  const state = JSON.parse(output.stdout) as GameState;
  expect(state.day).toBe(85);
  expect(state.currentPlayer).toBe(1);
  expect(state.battle).toBeNull();
  const work = mkdtempSync(join(tmpdir(), "homam-garrison-fixture-"));
  let replay;
  try {
    const path = join(work, "state.json");
    writeFileSync(path, output.stdout);
    replay = spawnSync(process.execPath, [continuation, path], {
      encoding: "utf8",
      timeout: 60_000,
    });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  expect(replay.status).toBe(0);
  expect(replay.stderr).toBe("");
  const summary = JSON.parse(replay.stdout);
  let battles = 0;
  let hires = 0;
  let byTime = false;
  const captures: { day: number; townId: string; owner: number; previousOwner: number }[] = [];
  const game = playComputerGame(state, 120, (current, events) => {
    for (const event of events) {
      if (event.type === "battleStarted" && event.guardId === null) battles++;
      if (event.type === "heroHired") hires++;
      if (event.type === "gameOver" && event.byTime === true) byTime = true;
      if (event.type === "townCaptured")
        captures.push({
          day: current.day,
          townId: event.townId,
          owner: event.owner,
          previousOwner: event.previousOwner,
        });
    }
  });
  expect(game.problems).toEqual([]);
  expect(summary).toEqual({
    command: chooseMapCommand(state),
    winner: game.state.winner,
    day: game.state.day,
    byTime,
    battles,
    hires,
    captures,
  });
}, 120_000);
