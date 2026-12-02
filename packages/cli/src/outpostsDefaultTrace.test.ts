import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createGame, playComputerGame } from "@homamru/core";
import { expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const script = fileURLToPath(
  new URL("../../../scripts/outposts-default-trace.mjs", import.meta.url),
);
const hash = (state: unknown) => createHash("sha256").update(JSON.stringify(state)).digest("hex");
function run(first: string, count: string) {
  return spawnSync(process.execPath, [script, first, count], {
    encoding: "utf8",
    timeout: 30000,
    maxBuffer: 50_000_000,
  });
}
it("наблюдение сохраняет полное состояние и фиксирует реальные события первого игрока", () => {
  const result = run("20001", "1");
  expect(result.status).toBe(0);
  expect(result.stderr).toBe("");
  const output = JSON.parse(result.stdout) as {
    games: {
      seed: number;
      winner: number;
      day: number;
      byTime: boolean;
      initialFingerprint: string;
      finalFingerprint: string;
      eliminated: unknown[];
      captures: unknown[];
      hires: unknown[];
      snapshots: { day: number }[];
    }[];
    failures: unknown[];
  };
  expect(output.failures).toEqual([]);
  expect(output.games).toHaveLength(1);
  const map = loadRivalsMap("four-outposts");
  const created = createGame(
    { ...map, players: map.players.map((p) => ({ ...p, kind: "computer" as const })) },
    20001,
    loadDefaults(),
  );
  if (!created.ok) throw new Error("Карта не загрузилась");
  const eliminated: unknown[] = [],
    captures: unknown[] = [],
    hires: unknown[] = [],
    battles: unknown[] = [],
    days: number[] = [];
  let pending: {
    day: number;
    attacker: number;
    defender: number | undefined;
    siege: boolean;
  } | null = null;
  let byTime = false;
  const game = playComputerGame(created.state, 120, (state, events) => {
    for (const e of events) {
      if (e.type === "battleStarted" && e.guardId === null) {
        const attacker = state.heroes.find((hero) => hero.id === e.heroId);
        const defender = state.heroes.find((hero) => hero.id === e.defenderHeroId);
        const town = state.objects.find(
          (object) => object.type === "town" && object.id === e.townId,
        );
        if (
          !attacker ||
          !state.battle ||
          (!defender && (!town || town.type !== "town")) ||
          pending !== null
        )
          throw new Error("Нет участников боя");
        pending = {
          day: state.day,
          attacker: attacker.owner,
          defender: defender?.owner ?? (town?.type === "town" ? town.owner : undefined),
          siege: state.battle.state.siege !== null,
        };
      }
      if (e.type === "battleFinished" && pending !== null) {
        battles.push({ ...pending, outcome: e.outcome });
        pending = null;
      }
      if (e.type === "playerEliminated") eliminated.push({ day: state.day, ...e });
      if (e.type === "townCaptured") captures.push({ day: state.day, ...e });
      if (e.type === "heroHired") {
        const h = state.heroes.find((x) => x.id === e.heroId);
        if (!h) throw new Error("Нет героя");
        hires.push({ day: state.day, owner: h.owner, heroId: e.heroId, cost: e.cost });
      }
      if (e.type === "dayStarted" && [8, 15, 29].includes(e.day)) days.push(e.day);
      if (e.type === "gameOver" && e.byTime === true) byTime = true;
    }
  });
  expect(game.problems).toEqual([]);
  const saved = JSON.parse(
    readFileSync(
      new URL("../../../docs/analysis/outposts-gold-mine-holdout-pairs.json", import.meta.url),
      "utf8",
    ),
  ) as {
    baseline: { seed: number; order: number[]; winner: number; day: number; byTime: boolean }[];
  };
  const prior = saved.baseline.find((x) => x.seed === 20001 && x.order.join(",") === "0,1,2,3");
  expect(output.games[0]).toMatchObject({
    seed: 20001,
    winner: game.state.winner,
    day: game.state.day,
    byTime,
    initialFingerprint: hash(created.state),
    finalFingerprint: hash(game.state),
    eliminated,
    captures,
    hires,
    battles,
  });
  expect(output.games[0]?.snapshots.map((x) => x.day)).toEqual(days);
  expect(output.games[0]).toMatchObject({
    winner: prior?.winner,
    day: prior?.day,
    byTime: prior?.byTime,
  });
}, 60000);
it("отвергает неверный диапазон", () => {
  expect(run("0", "1").status).not.toBe(0);
  expect(run("1", "0").status).not.toBe(0);
}, 60000);
