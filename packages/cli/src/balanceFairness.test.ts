// Сторож грубого перекоса: не доказательство равенства шансов на всех сидах.
import { createGame, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { balanceMap, balanceState } from "./balanceStudy.ts";
import { loadDefaults, loadRivalsMap } from "./files.ts";
import type { BalanceMode } from "./balanceStudy.ts";

const cases: readonly [string, BalanceMode][] = [
  ["four-corners", "swapped"],
  ["four-corners", "rotated"],
  ["four-corners", "horizontal"],
  ["four-corners", "vertical"],
  ["four-corners", "reverse-mines"],
  ["test-rivals", "original"],
];

describe("защита от подавляющего перекоса", () => {
  it("контроль test-rivals не возвращается к перекосу после изменения маршрутов", () => {
    const map = loadRivalsMap("test-rivals");
    const content = loadDefaults();
    const wins = [0, 0];
    for (let seed = 1; seed <= 60; seed += 1) {
      const created = createGame(map, seed, content);
      if (!created.ok) throw new Error("Карта не загрузилась");
      const game = playComputerGame(created.state, 120);
      expect(game.problems).toEqual([]);
      const winner = game.state.winner;
      if (winner !== 0 && winner !== 1) throw new Error(`Сид ${seed}: нет победителя`);
      wins[winner] = (wins[winner] ?? 0) + 1;
    }
    // Диагностический порог 60 %, как в balance:check; результаты одного сида зависимы.
    expect(Math.max(...wins)).toBeLessThanOrEqual(36);
  }, 120_000);

  it.each(cases)(
    "карта %s, вариант %s",
    (mapId, mode) => {
      const map = balanceMap(loadRivalsMap(mapId), mode);
      const content = loadDefaults();
      const wins = [0, 0];
      for (let seed = 1; seed <= 20; seed += 1) {
        const created = createGame(map, seed, content);
        if (!created.ok) throw new Error("Карта не загрузилась");
        const game = playComputerGame(balanceState(created.state, mode), 120);
        expect(game.problems).toEqual([]);
        expect(game.state.outcome).toBe("victory");
        const winner = game.state.winner;
        if (winner !== 0 && winner !== 1) throw new Error(`Сид ${seed}: нет победителя`);
        wins[winner] = (wins[winner] ?? 0) + 1;
      }
      // 20 партий допускают случайный разброс; 17:3 и хуже считаются тревожным перекосом.
      expect(wins[0]).toBeGreaterThanOrEqual(4);
      expect(wins[1]).toBeGreaterThanOrEqual(4);
    },
    120_000,
  );
});
