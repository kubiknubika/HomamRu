// Развилка проверяется из состояния независимого прогона, командами ядра.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyCommand, chooseMapCommand, createGame, playComputerGame } from "@homamru/core";
import type { Command } from "@homamru/core";
import { expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

it("разовая шахта и возврат воспроизводятся из общей позиции", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-opening-mine.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [script, "four-outposts", "1", "1"], {
    encoding: "utf8",
    timeout: 150_000,
  });
  expect(output.status).toBe(0);
  expect(output.stderr).toBe("");
  const report = JSON.parse(output.stdout);
  expect(report.failures).toEqual([]);
  expect(report.games).toHaveLength(24);
  const entry = report.games.find(
    (game: { order: number[] }) => game.order.join(",") === "0,1,2,3",
  );
  const map = loadRivalsMap("four-outposts");
  const created = createGame(
    { ...map, players: map.players.map((p) => ({ ...p, kind: "computer" })) },
    1,
    loadDefaults(),
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  let byTime = false;
  const original = playComputerGame(created.state, 120, (_state, events) => {
    byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
  });
  expect(original.problems).toEqual([]);
  expect(entry.ordinary).toEqual({
    winner: original.state.winner,
    day: original.state.day,
    byTime,
  });
  let state = created.state;
  let found = false;
  for (const command of original.commands) {
    if (state.day === 3 && state.currentPlayer === 0 && command.type === "endTurn") {
      found = true;
      break;
    }
    const result = applyCommand(state, command);
    if (!result.ok) throw new Error(result.message);
    state = result.state;
  }
  expect(found).toBe(true);
  expect(entry.fingerprint).toBe(createHash("sha256").update(JSON.stringify(state)).digest("hex"));
  expect(chooseMapCommand(state)).toEqual({ type: "endTurn", player: 0 });
  const moved = applyCommand(state, entry.commands.outward as Command);
  if (!moved.ok) throw new Error(moved.message);
  expect(
    moved.events.some(
      (event) =>
        event.type === "mineCaptured" &&
        event.objectId === entry.commands.mine &&
        event.previousOwner === null &&
        event.owner === 0,
    ),
  ).toBe(true);
  expect(moved.state.battle).toBeNull();
  const returned = applyCommand(moved.state, entry.commands.returning as Command);
  if (!returned.ok) throw new Error(returned.message);
  expect(returned.state.battle).toBeNull();
  const hero = returned.state.heroes.find((item) => item.owner === 0);
  const originalHero = state.heroes.find((item) => item.owner === 0);
  if (!hero || !originalHero) throw new Error("Нет героя");
  expect({ x: hero.x, y: hero.y }).toEqual(entry.commands.home);
  const normalized = {
    ...returned.state,
    heroes: returned.state.heroes.map((item) =>
      item.id === hero.id ? { ...item, movement: originalHero.movement } : item,
    ),
    objects: returned.state.objects.map((object) =>
      object.type === "mine" && object.id === entry.commands.mine
        ? { ...object, owner: null }
        : object,
    ),
  };
  expect(normalized).toEqual(state);
  expect(chooseMapCommand(returned.state)).toEqual(entry.next);
  let changedByTime = false;
  const changed = playComputerGame(returned.state, 120, (_state, events) => {
    changedByTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
  });
  expect(changed.problems).toEqual([]);
  expect(entry.alternative).toEqual({
    winner: changed.state.winner,
    day: changed.state.day,
    byTime: changedByTime,
  });
}, 180_000);
