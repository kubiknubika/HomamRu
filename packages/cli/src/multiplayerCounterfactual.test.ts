// Контрфакт строится на точном повторе команд, не подменяет сохранённое состояние.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyCommand, createGame, playComputerGame } from "@homamru/core";
import { expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

it("пропуск первой атаки воспроизводится отдельным повтором и не меняет исход оригинала", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-first-attack-skip.mjs", import.meta.url),
  );
  const process = spawnSync(globalThis.process.execPath, [script, "three-frontiers", "1", "1"], {
    encoding: "utf8",
    timeout: 90_000,
  });
  expect(process.stderr).toBe("");
  expect(process.status).toBe(0);
  const report = JSON.parse(process.stdout);
  expect(report.failures).toEqual([]);
  expect(report.games).toHaveLength(6);
  const entry = report.games.find((game: { order: number[] }) => game.order.join(",") === "0,1,2");
  const map = loadRivalsMap("three-frontiers");
  const created = createGame(
    { ...map, players: map.players.map((player) => ({ ...player, kind: "computer" })) },
    1,
    loadDefaults(),
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  let originalByTime = false;
  const original = playComputerGame(created.state, 120, (_state, events) => {
    originalByTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
  });
  expect(original.problems).toEqual([]);
  expect(entry.original).toEqual({
    winner: original.state.winner,
    day: original.state.day,
    byTime: originalByTime,
  });
  let current = created.state;
  let observed:
    | {
        first: { day: number; attacker: number };
        problems: readonly string[];
        winner: number | null;
        day: number;
        byTime: boolean;
      }
    | undefined;
  for (const command of original.commands) {
    const applied = applyCommand(current, command);
    if (!applied.ok) throw new Error(applied.message);
    const first = applied.events.find(
      (event) => event.type === "battleStarted" && event.guardId === null,
    );
    if (first?.type === "battleStarted") {
      const attacker = current.heroes.find((hero) => hero.id === first.heroId);
      if (attacker === undefined) throw new Error("Нет нападающего");
      const firstObserved = { day: current.day, attacker: attacker.owner };
      const skipped = applyCommand(current, { type: "endTurn", player: attacker.owner });
      if (!skipped.ok) throw new Error(skipped.message);
      let byTime = skipped.events.some(
        (event) => event.type === "gameOver" && event.byTime === true,
      );
      const resumed = playComputerGame(skipped.state, 120, (_state, events) => {
        byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
      });
      observed = {
        first: firstObserved,
        problems: resumed.problems,
        winner: resumed.state.winner,
        day: resumed.state.day,
        byTime,
      };
      break;
    }
    current = applied.state;
  }
  if (observed === undefined) throw new Error("Нет первого боя");
  expect(entry.firstBattle).toMatchObject(observed.first);
  expect(observed.problems).toEqual([]);
  expect(entry.skipped).toEqual({
    winner: observed.winner,
    day: observed.day,
    byTime: observed.byTime,
  });
}, 110_000);
