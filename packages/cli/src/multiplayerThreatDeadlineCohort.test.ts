import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

type Trace = {
  initialFingerprint: string;
  events: { day: number; event: { type: string; outcome?: string } }[];
};
const saved = JSON.parse(
  gunzipSync(
    readFileSync(
      new URL("../../../docs/analysis/threat-order-deadline-traces.json.gz", import.meta.url),
    ),
  ).toString("utf8"),
) as Record<string, Trace>;
function run(name: string, input: unknown, args: string[] = []) {
  const script = fileURLToPath(new URL(`../../../scripts/${name}`, import.meta.url));
  return spawnSync(process.execPath, [script, ...args], {
    input: JSON.stringify(input),
    encoding: "utf8",
    timeout: 60_000,
    maxBuffer: 10 * 1024 * 1024,
  });
}
function pair() {
  return {
    baseline: [structuredClone(saved["four-base"]), structuredClone(saved["three-base"])],
    candidate: [structuredClone(saved["four-exp"]), structuredClone(saved["three-exp"])],
  };
}

describe("сводка новых сроков", () => {
  it("подсчитывает события и первое расхождение для двух записанных пар", () => {
    const output = run("multiplayer-threat-deadline-summary.mjs", pair());
    if (output.status !== 0) throw new Error(output.stderr);
    const result = JSON.parse(output.stdout) as {
      games: {
        mapId: string;
        firstDifference: { day: number; index: number };
        late: {
          battles: number;
          captures: number;
          hires: number;
          repeatingVictoryAndRehire: { participants: (number | string)[]; days: number[] }[];
        };
      }[];
    };
    const four = result.games.find((row) => row.mapId === "four-outposts");
    const three = result.games.find((row) => row.mapId === "three-frontiers");
    expect(four?.firstDifference).toMatchObject({ day: 9, index: 239 });
    expect(four?.late).toMatchObject({ battles: 36, hires: 36, captures: 0 });
    expect(four?.late.repeatingVictoryAndRehire[0]?.participants).toEqual([0, 2, "H2"]);
    expect(four?.late.repeatingVictoryAndRehire[0]?.days).toEqual(
      Array.from({ length: 36 }, (_, i) => i + 85),
    );
    expect(three?.firstDifference).toMatchObject({ day: 19, index: 359 });
    expect(three?.late).toMatchObject({ battles: 3, hires: 3, captures: 0 });
  });

  it("не считает победой с повторным наймом проигрыш и отсутствие найма", () => {
    const data = pair();
    const four = data.candidate[0];
    if (!four) throw new Error("Нет трассы");
    four.events = four.events.filter(({ day, event }) => day !== 85 || event.type !== "heroHired");
    const finish = four.events.find(
      ({ day, event }) => day === 86 && event.type === "battleFinished",
    );
    if (!finish) throw new Error("Нет события боя");
    finish.event.outcome = "lost";
    const output = run("multiplayer-threat-deadline-summary.mjs", data);
    if (output.status !== 0) throw new Error(output.stderr);
    const result = JSON.parse(output.stdout) as {
      games: { mapId: string; late: { repeatingVictoryAndRehire: { days: number[] }[] } }[];
    };
    const days = result.games.find((row) => row.mapId === "four-outposts")?.late
      .repeatingVictoryAndRehire[0]?.days;
    expect(days).toHaveLength(34);
    expect(days).not.toContain(85);
    expect(days).not.toContain(86);
  });

  it("отклоняет несовпадающий отпечаток и повторные пары", () => {
    const data = pair();
    if (!data.candidate[0]) throw new Error("Нет трассы");
    data.candidate[0].initialFingerprint = "wrong";
    expect(run("multiplayer-threat-deadline-summary.mjs", data).status).not.toBe(0);
    const duplicate = pair();
    duplicate.candidate.push(duplicate.candidate[0]);
    expect(run("multiplayer-threat-deadline-summary.mjs", duplicate).status).not.toBe(0);
  });

  it("восстанавливает позднюю опытную позицию и доигрывает её обычным ИИ", () => {
    const output = run("multiplayer-threat-late-cohort.mjs", {
      candidate: [saved["four-exp"], saved["three-exp"]],
    });
    if (output.status !== 0) throw new Error(output.stderr);
    const result = JSON.parse(output.stdout) as {
      games: {
        sameCommands: boolean;
        sameFinalState: boolean;
        living: number[];
        result: { day: number; byTime: boolean };
      }[];
    };
    expect(result.games).toHaveLength(2);
    for (const game of result.games) {
      expect(game.living).toEqual([0, 2]);
      expect(game.sameCommands).toBe(true);
      expect(game.sameFinalState).toBe(true);
      expect(game.result).toMatchObject({ day: 121, byTime: true });
    }
  }, 120_000);

  it("отклоняет некорректное разбиение повторов", () => {
    expect(
      run("multiplayer-threat-deadline-cohort.mjs", {}, ["baseline", "3", "3"]).status,
    ).not.toBe(0);
    expect(
      run("multiplayer-threat-deadline-cohort.mjs", {}, ["unknown", "0", "1"]).status,
    ).not.toBe(0);
  });
});
