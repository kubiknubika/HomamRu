// Контрфакт использует законную команду из общего состояния после настоящего боя.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyCommand, createGame, playComputerGame } from "@homamru/core";
import { expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

it("возвращение в город после боя повторяется из той же позиции", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-after-battle-home.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [script, "four-outposts", "1", "1"], {
    encoding: "utf8",
    timeout: 150_000,
  });
  expect(output.stderr).toBe("");
  expect(output.status).toBe(0);
  const report = JSON.parse(output.stdout);
  expect(report.failures).toEqual([]);
  expect(report.games).toHaveLength(24);
  const entry = report.games.find(
    (game: { order: number[] }) => game.order.join(",") === "0,1,2,3",
  );
  expect(entry.alternative).not.toBeNull();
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
  expect(entry.original).toEqual({
    winner: original.state.winner,
    day: original.state.day,
    byTime,
  });
  let state = created.state;
  let first: { heroId: string; attacker: number; defender: number; day: number } | undefined;
  let afterBattle: typeof state | undefined;
  for (const command of original.commands) {
    const result = applyCommand(state, command);
    if (!result.ok) throw new Error(result.message);
    const start = result.events.find(
      (event) =>
        event.type === "battleStarted" && event.guardId === null && event.defenderHeroId !== null,
    );
    if (start?.type === "battleStarted" && first === undefined) {
      const attacker = state.heroes.find((hero) => hero.id === start.heroId);
      const defender = state.heroes.find((hero) => hero.id === start.defenderHeroId);
      if (!attacker || !defender) throw new Error("Нет участников боя");
      first = {
        heroId: attacker.id,
        attacker: attacker.owner,
        defender: defender.owner,
        day: state.day,
      };
    }
    if (first && result.events.some((event) => event.type === "battleFinished")) {
      afterBattle = result.state;
      break;
    }
    state = result.state;
  }
  if (first === undefined || afterBattle === undefined) throw new Error("Первый бой не закончен");
  expect(entry.firstBattle).toEqual(first);
  const after = applyCommand(afterBattle, entry.command);
  if (!after.ok) throw new Error(after.message);
  expect(after.state.battle).toBeNull();
  const hero = after.state.heroes.find((item) => item.id === first?.heroId);
  expect({ x: hero?.x, y: hero?.y }).toEqual(entry.home);
  expect(
    after.state.objects.some(
      (item) =>
        item.type === "town" &&
        item.owner === first?.attacker &&
        item.x === hero?.x &&
        item.y === hero?.y,
    ),
  ).toBe(true);
  let changedByTime = after.events.some(
    (event) => event.type === "gameOver" && event.byTime === true,
  );
  const changed = playComputerGame(after.state, 120, (_state, events) => {
    changedByTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
  });
  expect(changed.problems).toEqual([]);
  expect(entry.alternative).toEqual({
    winner: changed.state.winner,
    day: changed.state.day,
    byTime: changedByTime,
  });
}, 180_000);

it("не подменяет неприменимые развилки и сохраняет исход при той же команде", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-after-battle-home.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [script, "three-frontiers", "1", "1"], {
    encoding: "utf8",
    timeout: 150_000,
  });
  expect(output.status).toBe(0);
  expect(output.stderr).toBe("");
  const report = JSON.parse(output.stdout);
  expect(report.failures).toEqual([]);
  expect(report.games).toHaveLength(6);
  const unavailable = report.games.filter(
    (item: { alternative: unknown }) => item.alternative === null,
  );
  const same = report.games.filter(
    (item: { alternative: unknown; command: unknown; ordinary: unknown }) =>
      item.alternative !== null && JSON.stringify(item.command) === JSON.stringify(item.ordinary),
  );
  expect(unavailable).toHaveLength(4);
  expect(same).toHaveLength(1);
  expect(same[0].alternative).toEqual(same[0].original);
}, 180_000);
