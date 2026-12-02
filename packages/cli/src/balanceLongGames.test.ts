// Шесть выделенных циклических партий: раньше доходили до предела карты.
import { createGame, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { balanceMap, balanceState } from "./balanceStudy.ts";
import { loadDefaults, loadRivalsMap } from "./files.ts";
import type { BalanceMode } from "./balanceStudy.ts";

const cases: readonly [BalanceMode, number][] = [
  ["original", 4],
  ["original", 10],
  ["original", 25],
  ["swapped", 23],
  ["swapped", 29],
  ["swapped", 31],
];

describe("выделенные долгие партии", () => {
  it.each(cases)(
    "%s, сид %i: завершается до исхода по сроку",
    (mode, seed) => {
      const created = createGame(
        balanceMap(loadRivalsMap("four-corners"), mode),
        seed,
        loadDefaults(),
      );
      if (!created.ok) throw new Error("Карта не загрузилась");
      let timeVictory = false;
      const game = playComputerGame(balanceState(created.state, mode), 120, (_state, events) => {
        timeVictory ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
      });
      expect(game.problems).toEqual([]);
      expect(game.state.winner).not.toBeNull();
      expect(timeVictory).toBe(false);
      expect(game.state.day).toBeLessThanOrEqual(120);
    },
    30_000,
  );
});

describe("почти равные армии на Открытой долине", () => {
  // Сиды 2 и 9 выявили новые исходы по сроку в отклонённой пробе засады;
  // swapped 4 — при преждевременном выборе ближайшей охраны.
  it.each([
    ["original", 1],
    ["swapped", 1],
    ["original", 2],
    ["swapped", 2],
    ["swapped", 4],
    ["original", 9],
    ["swapped", 9],
  ] as const)(
    "%s, сид %i: партия не зацикливается до исхода по сроку",
    (mode, seed) => {
      const created = createGame(
        balanceMap(loadRivalsMap("open-valley"), mode),
        seed,
        loadDefaults(),
      );
      if (!created.ok) throw new Error("Карта не загрузилась");
      let timeVictory = false;
      const game = playComputerGame(balanceState(created.state, mode), 120, (_state, events) => {
        timeVictory ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
      });
      expect(game.problems).toEqual([]);
      expect(game.state.winner).not.toBeNull();
      expect(timeVictory).toBe(false);
      expect(game.state.day).toBeLessThanOrEqual(120);
    },
    30_000,
  );
});

describe("Длинный обход: регрессии приоритета пустого города", () => {
  // 18 и 21 — оборона гарнизоном; 42 — прогноз ответа при немедленном захвате.
  it.each([
    ["original", 18],
    ["swapped", 21],
    ["original", 42],
  ] as const)(
    "%s, сид %i: завершается до срока",
    (mode, seed) => {
      const created = createGame(
        balanceMap(loadRivalsMap("long-detour"), mode),
        seed,
        loadDefaults(),
      );
      if (!created.ok) throw new Error("Карта не загрузилась");
      let byTime = false;
      const game = playComputerGame(balanceState(created.state, mode), 120, (_state, events) => {
        byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
      });
      expect(game.problems).toEqual([]);
      expect(game.state.outcome).toBe("victory");
      expect(game.state.winner).not.toBeNull();
      expect(byTime).toBe(false);
      expect(game.state.day).toBeLessThanOrEqual(120);
    },
    30_000,
  );
});
