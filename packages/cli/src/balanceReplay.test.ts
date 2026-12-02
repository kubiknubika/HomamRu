import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createGame, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const script = fileURLToPath(new URL("../../../scripts/balance-replay.mjs", import.meta.url));

function run(...args: string[]) {
  return spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
}

describe("повтор отдельной партии для диагностики", () => {
  it("показывает только запрошенные дни и результат исходной партии", () => {
    const runResult = run("original", "1", "1", "2");
    expect(runResult.stderr).toBe("");
    expect(runResult.status).toBe(0);
    const lines = runResult.stdout
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    const commands = lines.filter((line) => line.kind === "command");
    expect(commands.length).toBeGreaterThan(0);
    expect(commands.every((line) => line.day >= 1 && line.day <= 2)).toBe(true);
    const created = createGame(loadRivalsMap("four-corners"), 1, loadDefaults());
    if (!created.ok) throw new Error("Карта не загрузилась");
    const game = playComputerGame(created.state, 120);
    expect(game.problems).toEqual([]);
    expect(lines.at(-1)).toEqual({
      kind: "result",
      mode: "original",
      seed: 1,
      mapId: "four-corners",
      day: game.state.day,
      outcome: game.state.outcome,
      winner: game.state.winner,
    });
  }, 30_000);

  it("повторяет запрошенную карту вместо карты по умолчанию", () => {
    // После снижения бюджета этот же сид заканчивается раньше 25-го дня.
    const replay = run("original", "1", "18", "20", "open-valley");
    expect(replay.stderr).toBe("");
    expect(replay.status).toBe(0);
    const lines = replay.stdout
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(lines.some((line) => line.kind === "command" && line.day === 18)).toBe(true);
    expect(
      lines
        .filter((line) => line.kind !== "result")
        .every((line) => line.day >= 18 && line.day <= 20),
    ).toBe(true);
    expect(
      lines.some((line) => line.kind === "event" && line.event.type === "battleFinished"),
    ).toBe(true);
    const afterEnd = run("original", "1", "25", "28", "open-valley");
    expect(afterEnd.stderr).toBe("");
    expect(afterEnd.status).toBe(0);
    expect(
      afterEnd.stdout
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line)),
    ).toEqual([lines.at(-1)]);
    const created = createGame(loadRivalsMap("open-valley"), 1, loadDefaults());
    if (!created.ok) throw new Error("Карта не загрузилась");
    const game = playComputerGame(created.state, 120);
    expect(game.problems).toEqual([]);
    expect(lines.at(-1)).toEqual({
      kind: "result",
      mode: "original",
      seed: 1,
      mapId: "open-valley",
      day: game.state.day,
      outcome: game.state.outcome,
      winner: game.state.winner,
    });
  }, 30_000);

  it("отклоняет неверный вариант, диапазон и идентификатор карты", () => {
    expect(run("unknown", "1", "1", "2").status).not.toBe(0);
    expect(run("original", "1", "121", "120").status).not.toBe(0);
    expect(run("original", "1", "1", "2", "../invalid").status).not.toBe(0);
  });
});
