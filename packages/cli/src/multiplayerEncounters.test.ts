// Наблюдение не должно менять партии; первые события сверяются с независимым прогоном ядра.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { armyValue, createGame, playComputerGame } from "@homamru/core";
import { expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

it("диагностика повторяет исход и реальные события партии", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-encounters.mjs", import.meta.url),
  );
  const result = spawnSync(process.execPath, [script, "three-frontiers", "1", "1"], {
    encoding: "utf8",
    timeout: 60_000,
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  const report = JSON.parse(result.stdout);
  expect(report.failures).toEqual([]);
  expect(report.games).toHaveLength(6);
  const recorded = report.games.find(
    (game: { order: number[] }) => game.order.join(",") === "0,1,2",
  );
  expect(recorded).toBeDefined();
  const map = loadRivalsMap("three-frontiers");
  const created = createGame(
    { ...map, players: map.players.map((player) => ({ ...player, kind: "computer" })) },
    1,
    loadDefaults(),
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  const captures: unknown[] = [];
  const eliminated: unknown[] = [];
  const hired: unknown[] = [];
  const days: number[] = [];
  let first: Record<string, unknown> | undefined;
  let battleCount = 0;
  let byTime = false;
  const played = playComputerGame(created.state, 120, (state, events) => {
    for (const event of events) {
      if (event.type === "battleStarted") {
        battleCount += 1;
        const attacker = state.heroes.find((hero) => hero.id === event.heroId);
        const defender = state.heroes.find((hero) => hero.id === event.defenderHeroId);
        const town = state.objects.find(
          (object) => object.type === "town" && object.id === event.townId,
        );
        if (attacker === undefined || state.battle === null) throw new Error("Нет участников боя");
        first ??= {
          day: state.day,
          attacker: attacker.owner,
          defender: defender?.owner ?? (town?.type === "town" ? town.owner : null),
          guard: event.guardId !== null,
          siege: state.battle.state.siege !== null,
          attackerValue: armyValue(state, attacker.army),
          defenderValue:
            (defender ? armyValue(state, defender.army) : 0) +
            (town?.type === "town" ? armyValue(state, town.garrison) : 0),
        };
      }
      if (event.type === "heroHired") {
        const hero = state.heroes.find((item) => item.id === event.heroId);
        if (hero === undefined) throw new Error("Нет нанятого героя");
        hired.push({
          day: state.day,
          owner: hero.owner,
          army: armyValue(state, event.army),
          cost: event.cost,
        });
      }
      if (event.type === "townCaptured") captures.push({ day: state.day, ...event });
      if (event.type === "playerEliminated") eliminated.push({ day: state.day, ...event });
      if (event.type === "dayStarted" && [8, 15, 29].includes(event.day)) days.push(event.day);
      if (event.type === "gameOver" && event.byTime === true) byTime = true;
    }
  });
  expect(played.problems).toEqual([]);
  expect(recorded).toMatchObject({
    winner: played.state.winner,
    day: played.state.day,
    byTime,
    captures,
    eliminated,
    hired,
  });
  expect(recorded.battles).toHaveLength(battleCount);
  if (first === undefined) throw new Error("Нет первого боя");
  expect(recorded.battles[0]).toMatchObject(first);
  expect(recorded.snapshots.map((snapshot: { day: number }) => snapshot.day)).toEqual(days);
}, 75_000);
