// Диагностика меняет укрепления только в копии непосредственно перед боем.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyCommand, createGame, playBattleOut, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { balanceMap, balanceState } from "./balanceStudy.ts";
import { loadDefaults, loadRivalsMap } from "./files.ts";

const script = fileURLToPath(
  new URL("../../../scripts/balance-siege-counterfactual.mjs", import.meta.url),
);

function reference(mapId: string) {
  const created = createGame(balanceMap(loadRivalsMap(mapId), "original"), 1, loadDefaults());
  if (!created.ok) throw new Error("Карта не загрузилась");
  const initial = balanceState(created.state, "original");
  const game = playComputerGame(initial, 120);
  if (game.problems.length > 0 || game.state.winner === null)
    throw new Error("Партия не закончена");
  let state = initial;
  for (const command of game.commands) {
    const before = state;
    const result = applyCommand(before, command);
    if (!result.ok) throw new Error("Повтор отклонён");
    state = result.state;
    const fight = result.events.find(
      (event) => event.type === "battleStarted" && event.defenderHeroId !== null,
    );
    if (fight === undefined || fight.type !== "battleStarted") continue;
    const summary = {
      day: before.day,
      attacker: before.currentPlayer,
      townId: fight.townId,
    };
    if (state.battle === null || state.battle.state.siege === null)
      return { kind: "not-siege", ...summary };
    const alternate = {
      ...before,
      objects: before.objects.map((object) =>
        object.type === "town" && object.id === fight.townId
          ? {
              ...object,
              buildings: object.buildings.filter(
                (id) => !["fort", "citadel", "castle"].includes(id),
              ),
            }
          : object,
      ),
    };
    const alternative = applyCommand(alternate, command);
    if (!alternative.ok || alternative.state.battle?.state.siege !== null) {
      throw new Error("Полевой бой не создан");
    }
    const completed = (battle: typeof state) => {
      const end = playBattleOut(battle).events.find((event) => event.type === "battleFinished");
      if (end === undefined) throw new Error("Бой не закончен");
      return {
        outcome: end.outcome,
        heroLosses: end.heroLosses,
        defenderLosses: end.defenderLosses,
      };
    };
    return {
      kind: "compared",
      ...summary,
      actual: completed(state),
      withoutFort: completed(alternative.state),
    };
  }
  return { kind: "no-hero-fight" };
}

describe("сравнение осады с гипотетическим полевым боем", () => {
  it.each(["open-valley", "test-rivals"])(
    "%s: повторяет первую встречу и результат контрольного варианта независимо",
    (mapId) => {
      const args = [script, mapId, "original", "1", "1"];
      const first = spawnSync(process.execPath, args, { encoding: "utf8" });
      const again = spawnSync(process.execPath, args, { encoding: "utf8" });
      expect(first.stderr).toBe("");
      expect(first.status).toBe(0);
      expect(again.status).toBe(0);
      expect(first.stdout).toEqual(again.stdout);
      const output = JSON.parse(first.stdout);
      expect(output.games).toHaveLength(1);
      expect(output.games[0].comparison).toEqual(reference(mapId));
    },
    30_000,
  );

  it("отклоняет неправильные входные параметры", () => {
    expect(spawnSync(process.execPath, [script, "../bad"]).status).not.toBe(0);
    expect(
      spawnSync(process.execPath, [script, "open-valley", "unknown", "1", "1"]).status,
    ).not.toBe(0);
    expect(
      spawnSync(process.execPath, [script, "open-valley", "original", "1", "0"]).status,
    ).not.toBe(0);
  });
});
