import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { chooseMapCommand } from "@homamru/core";
import type { Command, GameState } from "@homamru/core";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(
  new URL("../../../scripts/multiplayer-deadline-trace.mjs", import.meta.url),
);
function run(...args: string[]) {
  return spawnSync(process.execPath, [script, ...args], { encoding: "utf8", timeout: 60_000 });
}

describe("повтор многопользовательских партий", () => {
  it("пишет команды, события и воспроизводит состояние до команды", () => {
    const output = run("four-outposts", "2", "0,1,2,3");
    if (output.status !== 0) throw new Error(output.stderr);
    const trace = JSON.parse(output.stdout) as {
      result: { winner: number; day: number; byTime: boolean };
      finalFingerprint: string;
      commands: {
        day: number;
        player: number;
        onMap: boolean;
        command: Command;
        before?: string;
      }[];
      events: { index: number; day: number; event: { type: string; byTime?: boolean } }[];
      turns: { index: number; day: number; player: number }[];
    };
    expect(trace.result).toEqual({ winner: 2, day: 42, byTime: false });
    expect(trace.events.filter(({ event }) => event.type === "gameOver")).toHaveLength(1);
    expect(
      trace.turns.every(({ index }) => trace.commands[index]?.command.type === "endTurn"),
    ).toBe(true);
    const at = trace.commands[239];
    expect(at).toMatchObject({
      day: 9,
      player: 0,
      onMap: true,
      command: { type: "endTurn", player: 0 },
    });
    const snapshot = run("four-outposts", "2", "0,1,2,3", "239");
    if (snapshot.status !== 0) throw new Error(snapshot.stderr);
    const state = JSON.parse(snapshot.stdout) as GameState;
    expect(createHash("sha256").update(JSON.stringify(state)).digest("hex")).toBe(at?.before);
    expect(chooseMapCommand(state)).toEqual(at?.command);
    const continuationScript = fileURLToPath(
      new URL("../../../scripts/multiplayer-deadline-continue.mjs", import.meta.url),
    );
    const continued = spawnSync(process.execPath, [continuationScript], {
      encoding: "utf8",
      input: snapshot.stdout,
      timeout: 60_000,
    });
    if (continued.status !== 0) throw new Error(continued.stderr);
    expect(JSON.parse(continued.stdout)).toEqual({
      result: trace.result,
      finalFingerprint: trace.finalFingerprint,
      commands: trace.commands.slice(239).map(({ command }) => command),
    });
  }, 120_000);

  it("отклоняет неверные аргументы и перестановку", () => {
    for (const args of [
      [],
      ["four-outposts", "0", "0,1,2,3"],
      ["four-outposts", "2", "0,1,2,2"],
      ["four-outposts", "2", "0,1,2,3", "-1"],
    ]) {
      expect(run(...args).status).not.toBe(0);
    }
  }, 30_000);
});
