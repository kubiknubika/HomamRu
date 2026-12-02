import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { armyValue, createGame, playComputerGame } from "@homamru/core";
import type { TownState } from "@homamru/core";
import { expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

it("диагностика начала не меняет состояние и записывает срезы после ходов", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-opening.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [script, "three-frontiers", "1", "1"], {
    encoding: "utf8",
    timeout: 60_000,
  });
  expect(output.status).toBe(0);
  expect(output.stderr).toBe("");
  const report = JSON.parse(output.stdout);
  expect(report.failures).toEqual([]);
  expect(report.games).toHaveLength(6);
  const record = report.games.find((game: { order: number[] }) => game.order.join(",") === "0,1,2");
  const map = loadRivalsMap("three-frontiers");
  const created = createGame(
    { ...map, players: map.players.map((player) => ({ ...player, kind: "computer" })) },
    1,
    loadDefaults(),
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  const turns: unknown[] = [];
  const firstBattle: { day: number; attacker: number; defender: number }[] = [];
  const game = playComputerGame(created.state, 7, (state, events) => {
    for (const event of events) {
      if (event.type === "turnEnded") {
        const player = state.players[event.player];
        const started = events.find((item) => item.type === "dayStarted");
        if (!player) throw new Error("Нет игрока");
        const towns = state.objects.filter(
          (object): object is TownState => object.type === "town" && object.owner === player.id,
        );
        const heroes = state.heroes.filter((hero) => hero.owner === player.id);
        turns.push({
          day: started?.type === "dayStarted" ? started.day - 1 : state.day,
          owner: player.id,
          player: {
            eliminated: player.eliminated,
            gold: player.resources.gold,
            mines: state.objects.filter(
              (object) => object.type === "mine" && object.owner === player.id,
            ).length,
            towns: towns.length,
            hero: heroes.map((hero) => ({
              id: hero.id,
              x: hero.x,
              y: hero.y,
              army: armyValue(state, hero.army),
              atHome: towns.some((town) => town.x === hero.x && town.y === hero.y),
            })),
            garrison: towns.reduce((sum, town) => sum + armyValue(state, town.garrison), 0),
          },
        });
      }
      if (event.type === "battleStarted" && event.guardId === null) {
        const attacker = state.heroes.find((hero) => hero.id === event.heroId);
        const defender = state.heroes.find((hero) => hero.id === event.defenderHeroId);
        const town = state.objects.find(
          (object): object is TownState => object.type === "town" && object.id === event.townId,
        );
        const defenderOwner = defender?.owner ?? town?.owner;
        if (!attacker || defenderOwner === undefined) throw new Error("Нет участников боя");
        firstBattle.push({
          day: state.day,
          attacker: attacker.owner,
          defender: defenderOwner,
        });
      }
    }
  });
  expect(game.problems).toEqual([]);
  expect(record.stopped.fingerprint).toBe(
    createHash("sha256").update(JSON.stringify(game.state)).digest("hex"),
  );
  expect(record.turns).toEqual(turns);
  expect(record.days.map((day: { day: number }) => day.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  expect(
    record.battles.map(
      ({ day, attacker, defender }: { day: number; attacker: number; defender: number }) => ({
        day,
        attacker,
        defender,
      }),
    ),
  ).toEqual(firstBattle);
}, 75_000);

it("отклоняет некорректные диапазоны", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/multiplayer-opening.mjs", import.meta.url),
  );
  const output = spawnSync(process.execPath, [script, "three-frontiers", "0", "1"], {
    encoding: "utf8",
  });
  expect(output.status).not.toBe(0);
});
