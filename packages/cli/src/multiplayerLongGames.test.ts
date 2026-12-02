// Регрессии: обычные партии не должны превращаться в победы по сроку.
import { createGame, playComputerGame } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { loadDefaults, loadRivalsMap } from "./files.ts";

describe("многопользовательские долгие партии", () => {
  it.each([
    ["four-outposts", 2, [0, 1, 2, 3]],
    ["four-outposts", 1, [0, 2, 3, 1]],
    ["four-outposts", 3, [1, 0, 2, 3]],
    ["four-outposts", 2, [1, 3, 2, 0]],
    ["three-frontiers", 4, [2, 0, 1]],
    ["three-frontiers", 9, [0, 1, 2]],
  ] as const)(
    "%s, сид %i: перестановка %j завершается до срока",
    (id, seed, order) => {
      const map = loadRivalsMap(id);
      if (!map.objects) throw new Error("Нет объектов карты");
      const players = order.map((side) => {
        const player = map.players[side];
        if (!player) throw new Error("Нет стороны карты");
        return { ...player, kind: "computer" as const };
      });
      const objects = map.objects.map((object) =>
        object.type === "town"
          ? { ...object, owner: order.findIndex((side) => side === object.owner) }
          : object,
      );
      const created = createGame({ ...map, players, objects }, seed, loadDefaults());
      if (!created.ok) throw new Error(JSON.stringify(created.errors));
      let byTime = false;
      const game = playComputerGame(created.state, map.daysLimit ?? 120, (_state, events) => {
        byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
      });
      expect(game.problems).toEqual([]);
      expect(game.state.outcome).toBe("victory");
      expect(game.state.winner).not.toBeNull();
      expect(byTime).toBe(false);
    },
    60_000,
  );
});
