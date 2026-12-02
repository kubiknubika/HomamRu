// Диагностика должна сравнивать именно пары с одинаковым исходным состоянием.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { applyCommand, armyValue, createGame, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { balanceMap, balanceState } from "./balanceStudy.ts";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const series = fileURLToPath(new URL("../../../scripts/balance-order-series.mjs", import.meta.url));
const compare = fileURLToPath(
  new URL("../../../scripts/balance-order-compare.mjs", import.meta.url),
);
const study = fileURLToPath(new URL("../../../scripts/balance-order-study.mjs", import.meta.url));
const rotation = fileURLToPath(
  new URL("../../../scripts/balance-rotation-probe.mjs", import.meta.url),
);
const assessment = new URL("../../../scripts/balance-order-assessment.mjs", import.meta.url).href;

describe("парное сравнение очереди", () => {
  it("записывает корректный сид, результат и отпечаток начального состояния", () => {
    const result = spawnSync(process.execPath, [series, "two-passes", "original", "1", "1"], {
      encoding: "utf8",
    });
    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output).toMatchObject({
      mapId: "two-passes",
      mode: "original",
      games: [{ seed: 1, first: 0 }],
    });
    expect(output.games[0].fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect([0, 1]).toContain(output.games[0].winner);
  }, 30_000);

  it("по запросу считает потери в боях с охраной, не меняя саму партию", () => {
    const plain = spawnSync(process.execPath, [series, "open-valley", "original", "1", "1"], {
      encoding: "utf8",
    });
    const observed = spawnSync(
      process.execPath,
      [series, "open-valley", "original", "1", "1", "--guards"],
      { encoding: "utf8" },
    );
    expect(plain.status).toBe(0);
    expect(observed.status).toBe(0);
    const plainGame = JSON.parse(plain.stdout).games[0];
    const game = JSON.parse(observed.stdout).games[0];
    const replay = spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("../../../scripts/balance-replay.mjs", import.meta.url)),
        "original",
        "1",
        "1",
        "120",
        "open-valley",
      ],
      { encoding: "utf8" },
    );
    expect(replay.status).toBe(0);
    const events = replay.stdout
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
      .filter((line) => line.kind === "event");
    const created = createGame(loadRivalsMap("open-valley"), 1, loadDefaults());
    if (!created.ok) throw new Error("Карта не загрузилась");
    let currentGuard = false;
    let battles = 0;
    let losses = 0;
    let firstHeroDay: number | undefined;
    for (const { day, event } of events) {
      if (event.type === "battleStarted") {
        currentGuard = event.guardId !== null;
        if (currentGuard) battles += 1;
        if (event.defenderHeroId !== null && firstHeroDay === undefined) firstHeroDay = day;
      }
      if (event.type === "battleFinished" && currentGuard) {
        losses += armyValue(
          created.state,
          event.heroLosses.map((loss: { creature: string; lost: number }) => ({
            creature: loss.creature,
            count: loss.lost,
          })),
        );
        currentGuard = false;
      }
    }
    expect(game.guards.battles[0] + game.guards.battles[1]).toBe(battles);
    expect(game.guards.losses[0] + game.guards.losses[1]).toBe(losses);
    expect(game.guards.firstHeroFight?.day).toBe(firstHeroDay);
    expect(
      game.guards.firstHeroFight === null || [0, 1].includes(game.guards.firstHeroFight.attacker),
    ).toBe(true);
    const { guards: _guards, ...withoutObservation } = game;
    expect(withoutObservation).toEqual(plainGame);
    const bad = spawnSync(
      process.execPath,
      [series, "open-valley", "original", "1", "1", "--unknown"],
      { encoding: "utf8" },
    );
    expect(bad.status).not.toBe(0);
  }, 30_000);

  it.each(["open-valley", "test-rivals"])(
    "%s: по запросу записывает реальные бои и не меняет партию",
    (mapId) => {
      const args = [series, mapId, "original", "1", "1"];
      const plain = spawnSync(process.execPath, args, { encoding: "utf8" });
      const observed = spawnSync(process.execPath, [...args, "--battles"], { encoding: "utf8" });
      expect(plain.status).toBe(0);
      expect(observed.status).toBe(0);
      const { battles, ...game } = JSON.parse(observed.stdout).games[0];
      expect(game).toEqual(JSON.parse(plain.stdout).games[0]);

      const created = createGame(balanceMap(loadRivalsMap(mapId), "original"), 1, loadDefaults());
      if (!created.ok) throw new Error("Карта не загрузилась");
      let state = balanceState(created.state, "original");
      const played = playComputerGame(state, 120);
      const expected = [];
      let active: null | {
        day: number;
        attacker: number;
        defenderHeroId: string | null;
        townId: string | null;
        siege: boolean;
      } = null;
      for (const command of played.commands) {
        const result = applyCommand(state, command);
        if (!result.ok) throw new Error("Повтор отклонил команду");
        state = result.state;
        for (const event of result.events) {
          if (event.type === "battleStarted" && event.guardId === null) {
            const attacker = state.heroes.find((hero) => hero.id === event.heroId)?.owner;
            if (attacker === undefined || state.battle === null) throw new Error("Нет боя");
            active = {
              day: state.day,
              attacker,
              defenderHeroId: event.defenderHeroId,
              townId: event.townId,
              siege: state.battle.state.siege !== null,
            };
          }
          if (event.type === "battleFinished" && active !== null) {
            const cost = (losses: typeof event.heroLosses) =>
              armyValue(
                state,
                losses.map((loss) => ({ creature: loss.creature, count: loss.lost })),
              );
            expected.push({
              ...active,
              outcome: event.outcome,
              attackerLoss: cost(event.heroLosses),
              defenderLoss: cost(event.defenderLosses),
            });
            active = null;
          }
        }
      }
      expect(expected.some((battle) => battle.siege)).toBe(true);
      expect(expected.some((battle) => !battle.siege)).toBe(true);
      expect(battles).toEqual(expected);
    },
    30_000,
  );

  it("запускает обе стороны и оба порядка в изолированной копии", () => {
    const result = spawnSync(process.execPath, [study, "two-passes", "1", "1"], {
      encoding: "utf8",
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output.comparisons.original.count).toBe(1);
    expect(output.comparisons.swapped.count).toBe(1);
    for (const mode of ["original", "swapped"]) {
      expect(output.comparisons[mode].normal.wins.reduce((a: number, b: number) => a + b)).toBe(1);
      expect(output.comparisons[mode].reversed.wins.reduce((a: number, b: number) => a + b)).toBe(
        1,
      );
    }
    expect(output.assessment.sideWins.reduce((a: number, b: number) => a + b)).toBe(4);
    expect(output.assessment.turnWins.reduce((a: number, b: number) => a + b)).toBe(4);
    expect(output.assessment.symmetryProblems).toEqual([]);
    const tooSmall = spawnSync(process.execPath, [study, "two-passes", "1", "1", "--strict"], {
      encoding: "utf8",
    });
    expect(tooSmall.status).not.toBe(0);
  }, 30_000);

  it("смена стороны и очереди не даёт грубого перекоса на Двух проходах", () => {
    const result = spawnSync(process.execPath, [study, "two-passes", "1", "12"], {
      encoding: "utf8",
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output.comparisons.original.count).toBe(12);
    expect(output.comparisons.swapped.count).toBe(12);
    // Это быстрый сторож воспроизведённого перекоса, а не доказательство баланса.
    expect(output.assessment.imbalance).toBe(false);
    // При одной из проб обе стороны по-прежнему прошли, но первый выиграл все 48 игр.
    // Не принимаем перенос перекоса на очередь за исправление сторон.
    expect(Math.min(...output.assessment.turnWins)).toBeGreaterThan(0);
  }, 120_000);

  it("разделяет преимущество очереди от преимущества стороны", () => {
    const source = `import {assessBalance, controlImbalance} from ${JSON.stringify(assessment)};
      const cases = [
        assessBalance([120,120], [120,120], []),
        assessBalance([120,120], [0,0], []),
        assessBalance([40,200], [28,108], []),
        assessBalance([120,120], [72,72], []),
        assessBalance([120,120], [73,72], []),
        assessBalance([120,120], [48,72], []),
        assessBalance([120,120], [47,72], [])
      ]; console.log(JSON.stringify({ cases, control: [controlImbalance([72,48]), controlImbalance([73,47])] }));`;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", source], {
      encoding: "utf8",
    });
    expect(result.status).toBe(0);
    const { cases, control } = JSON.parse(result.stdout);
    expect(control).toEqual([false, true]);
    expect(cases[0]).toMatchObject({ imbalance: false, turnImbalance: true, turnWins: [240, 0] });
    expect(cases[1]).toMatchObject({ imbalance: false, turnImbalance: true, turnWins: [0, 240] });
    expect(cases[2]).toMatchObject({
      imbalance: true,
      sideImbalance: true,
      firstWinDifference: true,
    });
    expect(cases[3].turnImbalance).toBe(false); // ровно 60 % — граница, не превышение.
    expect(cases[4].turnImbalance).toBe(true);
    expect(cases[5].firstWinDifference).toBe(false); // ровно 20 процентных пунктов.
    expect(cases[6].firstWinDifference).toBe(true);
  });

  it("не считает несимметричную карту доказательством перекоса сторон", () => {
    const result = spawnSync(process.execPath, [study, "test-rivals", "1", "30", "--strict"], {
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Карта несимметрична");
    expect(result.stderr).toContain("guard (8, 11)");
    expect(result.stderr).toContain("mine (9, 10)");
  });

  it("поворот Двух проходов сохраняет последовательность состояний партии", () => {
    const result = spawnSync(process.execPath, [rotation, "two-passes", "1"], { encoding: "utf8" });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output.mapId).toBe("two-passes");
    expect(output.seed).toBe(1);
    expect(output.comparedCommands).toBeGreaterThan(0);
    expect(output.divergence).toBeNull();
  }, 30_000);

  it("отклоняет несовпадающие начальные состояния и считает парные исходы", () => {
    const folder = mkdtempSync(join(tmpdir(), "homam-order-"));
    try {
      const a = join(folder, "a.json");
      const b = join(folder, "b.json");
      const base = { mapId: "test", mode: "original" };
      const game = {
        seed: 1,
        fingerprint: "a".repeat(64),
        first: 0,
        winner: 0,
        byTime: true,
        scores: [5, 5],
        assets: [2, 2],
      };
      writeFileSync(a, JSON.stringify({ ...base, games: [game] }));
      writeFileSync(b, JSON.stringify({ ...base, games: [{ ...game, first: 1, winner: 1 }] }));
      const run = () => spawnSync(process.execPath, [compare, a, b], { encoding: "utf8" });
      const result = run();
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)).toMatchObject({
        pairs: { firstWinsBoth: 1 },
        normal: { wins: [1, 0], time: 1, equalArmyAndAssets: 1 },
        reversed: { wins: [0, 1] },
      });
      writeFileSync(
        b,
        JSON.stringify({ ...base, games: [{ ...game, first: 1, fingerprint: "b".repeat(64) }] }),
      );
      expect(run().status).not.toBe(0);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
