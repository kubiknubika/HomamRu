import { applyCommand, createGame } from "@homamru/core";
import type { Command, GameState } from "@homamru/core";
import { CONTENT } from "@homamru/core/testkit";

export const TO_ZONE: Command = { type: "moveHero", player: 0, heroId: "A", path: ["E", "E"] };

/** Партия: герой в (1, 1), охранник в (4, 1). */
export function newGame(
  army: { creature: string; count: number }[],
  guardCount: number,
): GameState {
  const created = createGame(
    {
      id: "t",
      name: "Проверочная",
      terrain: Array.from({ length: 8 }, () => "........"),
      players: [{ hero: { x: 1, y: 1, attack: 1, army } }],
      objects: [{ type: "guard", x: 4, y: 1, creature: "militia", count: guardCount }],
    },
    11,
    CONTENT,
  );
  if (!created.ok) {
    throw new Error("партия не создана");
  }
  return created.state;
}

export function apply(state: GameState, command: Command): GameState {
  const result = applyCommand(state, command);
  if (!result.ok) {
    throw new Error(result.message);
  }
  return result.state;
}
