// Прогнозы используют отдельные жребии; фактический исход сверяется с событиями ядра.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { armyValue, createGame, playComputerGame } from "@homamru/core";
import { expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

it("первый бой и потери соответствуют отдельной полной партии", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-battle-forecast.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [script, "four-outposts", "1", "1"], {
    encoding: "utf8",
    timeout: 90_000,
  });
  expect(output.stderr).toBe("");
  expect(output.status).toBe(0);
  const report = JSON.parse(output.stdout);
  expect(report.failures).toEqual([]);
  expect(report.games).toHaveLength(24);
  expect(report.forecastSeeds).toEqual([0x12345678, 0x09abcdef, 0xc001d00d]);
  const recorded = report.games.find(
    (game: { order: number[] }) => game.order.join(",") === "0,1,2,3",
  );
  const map = loadRivalsMap("four-outposts");
  const created = createGame(
    { ...map, players: map.players.map((p) => ({ ...p, kind: "computer" })) },
    1,
    loadDefaults(),
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  let first:
    | {
        day: number;
        attacker: number;
        defender: number;
        attackerValue: number;
        defenderValue: number;
      }
    | undefined;
  let actual: number | undefined;
  const game = playComputerGame(created.state, 120, (state, events) => {
    for (const event of events) {
      if (
        event.type === "battleStarted" &&
        event.guardId === null &&
        event.defenderHeroId !== null &&
        first === undefined
      ) {
        const attacker = state.heroes.find((hero) => hero.id === event.heroId);
        const defender = state.heroes.find((hero) => hero.id === event.defenderHeroId);
        if (!attacker || !defender) throw new Error("Участник боя не найден");
        first = {
          day: state.day,
          attacker: attacker.owner,
          defender: defender.owner,
          attackerValue: armyValue(state, attacker.army),
          defenderValue: armyValue(state, defender.army),
        };
      }
      if (event.type === "battleFinished" && first !== undefined && actual === undefined) {
        actual =
          first.attackerValue -
          armyValue(
            state,
            event.heroLosses.map((loss) => ({ creature: loss.creature, count: loss.lost })),
          );
      }
    }
  });
  expect(game.problems).toEqual([]);
  if (first === undefined || actual === undefined) throw new Error("Первый бой не закончен");
  expect(recorded).toMatchObject({ ...first, actual });
  expect(recorded.forecasts).toHaveLength(3);
  expect(recorded.forecasts.every((value: number) => Number.isInteger(value) && value >= 0)).toBe(
    true,
  );
}, 110_000);
