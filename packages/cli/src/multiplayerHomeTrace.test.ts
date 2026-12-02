// Трасса должна повторять сохранённые исходы и реальные события продолжения.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyCommand, armyValue, createGame, playComputerGame } from "@homamru/core";
import { expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

it("сверяет обе партии и наблюдает остаток первого хода", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-home-trace.mjs", import.meta.url),
  );
  const data = fileURLToPath(
    new URL("../../../docs/analysis/multiplayer-after-battle-home-results.json", import.meta.url),
  );
  const result = spawnSync(process.execPath, [script, "four-outposts", "1", "1"], {
    encoding: "utf8",
    timeout: 150_000,
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  const report = JSON.parse(result.stdout);
  const batches = JSON.parse(readFileSync(data, "utf8"));
  const saved = batches.find(
    (batch: { mapId: string; firstSeed: number }) =>
      batch.mapId === "four-outposts" && batch.firstSeed === 1,
  ).games;
  expect(report.failures).toEqual([]);
  expect(report.games).toHaveLength(24);
  for (const row of report.games) {
    const reference = saved.find(
      (entry: { seed: number; order: number[] }) =>
        entry.seed === row.seed && entry.order.join(",") === row.order.join(","),
    );
    if (!reference) throw new Error("Нет сохранённой партии");
    expect(row.original.result).toEqual(reference.original);
    expect(row.alternative.result).toEqual(reference.alternative);
  }
  const row = report.games.find(
    (entry: { order: number[] }) => entry.order.join(",") === "0,1,2,3",
  );
  const reference = saved.find(
    (entry: { seed: number; order: number[] }) =>
      entry.seed === 1 && entry.order.join(",") === "0,1,2,3",
  );
  const map = loadRivalsMap("four-outposts");
  const created = createGame(
    { ...map, players: map.players.map((player) => ({ ...player, kind: "computer" })) },
    1,
    loadDefaults(),
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  const original = playComputerGame(created.state, 120);
  expect(original.problems).toEqual([]);
  let state = created.state;
  let found = false;
  let finished = false;
  for (const command of original.commands) {
    const applied = applyCommand(state, command);
    if (!applied.ok) throw new Error(applied.message);
    if (
      applied.events.some(
        (event) =>
          event.type === "battleStarted" && event.guardId === null && event.defenderHeroId !== null,
      )
    )
      found = true;
    state = applied.state;
    if (found && applied.events.some((event) => event.type === "battleFinished")) {
      finished = true;
      break;
    }
  }
  if (!finished) throw new Error("Первый бой не закончен");
  const moved = applyCommand(state, reference.command);
  if (!moved.ok) throw new Error(moved.message);
  let steps = 0;
  let transfer = 0;
  let mines = 0;
  let observed:
    | {
        position: {
          x: number;
          y: number;
          movement: number;
          atOwnTown: boolean;
          value: number;
        } | null;
        steps: number;
        transferredValue: number;
        minesCaptured: number;
      }
    | undefined;
  const resumed = playComputerGame(moved.state, 120, (current, events) => {
    if (observed !== undefined) return;
    for (const event of events) {
      if (event.type === "heroStepped" && event.heroId === reference.firstBattle.heroId) steps++;
      if (event.type === "creaturesTransferred" && event.heroId === reference.firstBattle.heroId) {
        transfer +=
          (event.from === "garrison" ? 1 : -1) *
          armyValue(current, [{ creature: event.creature, count: event.count }]);
      }
      if (event.type === "mineCaptured" && event.owner === reference.firstBattle.attacker) mines++;
      if (event.type === "turnEnded" && event.player === reference.firstBattle.attacker) {
        const hero = current.heroes.find((item) => item.id === reference.firstBattle.heroId);
        observed = {
          position: hero
            ? {
                x: hero.x,
                y: hero.y,
                movement: hero.movement,
                value: armyValue(current, hero.army),
                atOwnTown: current.objects.some(
                  (town) =>
                    town.type === "town" &&
                    town.owner === hero.owner &&
                    town.x === hero.x &&
                    town.y === hero.y,
                ),
              }
            : null,
          steps,
          transferredValue: transfer,
          minesCaptured: mines,
        };
      }
    }
  });
  expect(resumed.problems).toEqual([]);
  expect(observed).toBeDefined();
  expect(row.alternative.firstTurn).toEqual(observed);
}, 180_000);

it("подробный поздний повтор согласован со счётчиками полной трассы", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-home-late-replay.mjs", import.meta.url),
  );
  const data = fileURLToPath(
    new URL("../../../docs/analysis/four-outposts-home-traces.json", import.meta.url),
  );
  const runs = [
    { seed: "5", order: "2,1,3,0" },
    { seed: "3", order: "0,2,1,3" },
  ].map(({ seed, order }) => {
    const output = spawnSync(process.execPath, [script, "four-outposts", seed, order, "85"], {
      encoding: "utf8",
      timeout: 90_000,
    });
    if (output.status !== 0 || output.stderr !== "") throw new Error(output.stderr);
    return JSON.parse(output.stdout);
  });
  const traces = JSON.parse(readFileSync(data, "utf8")).flatMap(
    (batch: { games: unknown[] }) => batch.games,
  );
  const summary = runs.map((run) => {
    const trace = traces.find(
      (item: { seed: number; order: number[] }) =>
        item.seed === run.seed && item.order.join(",") === run.order.join(","),
    );
    if (!trace) throw new Error("Трасса не найдена");
    return {
      result: run.result,
      battles: run.battles.length,
      captures: run.captures.length,
      expectedResult: trace.alternative.result,
      expectedBattles: trace.alternative.lateBattles,
      expectedCaptures: trace.alternative.lateCaptures,
    };
  });
  expect(summary.map((row) => [row.result, row.battles, row.captures])).toEqual(
    summary.map((row) => [row.expectedResult, row.expectedBattles, row.expectedCaptures]),
  );
  expect(runs.map((run) => run.battles.length)).toEqual([36, 0]);
  expect(runs.map((run) => run.captures.length)).toEqual([0, 0]);
}, 180_000);

it("позднюю цель обороны можно повторить в исходной позиции", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-home-decision.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [script, "four-outposts", "5", "2,1,3,0", "85", "1"], {
    encoding: "utf8",
    timeout: 90_000,
  });
  expect(output.status).toBe(0);
  expect(output.stderr).toBe("");
  const { decision } = JSON.parse(output.stdout);
  expect(decision.hero).toMatchObject({ id: "B", x: 20, y: 5, value: 29780 });
  expect(decision.command).toEqual({
    type: "moveHero",
    player: 1,
    heroId: "B",
    path: ["W", "W", "W", "W", "W"],
  });
  expect(decision.towns.find((town: { id: string }) => town.id === "o2").garrison).toBe(60760);
  expect(decision.towns.find((town: { id: string }) => town.id === "o1").heroPath.days).toBe(2);
  expect(decision.enemies[0]).toMatchObject({ id: "H2", owner: 2, value: 2800 });
  expect(
    decision.enemies[0].townPaths.find((item: { townId: string }) => item.townId === "o2").path
      .days,
  ).toBe(2);
}, 120_000);
