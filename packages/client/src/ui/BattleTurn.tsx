import { commanderOf } from "@homamru/core";
import type { StackState } from "@homamru/core";

/** Текстовый индикатор остаётся прежним; сторона задаёт только декоративный тон. */
export function BattleTurnLabel({
  active,
  playerSide,
}: {
  readonly active: StackState;
  readonly playerSide: 0 | 1;
}) {
  const playerTurn = commanderOf(active) === playerSide;
  return (
    <div
      className={`battle-turn battle-turn-${playerTurn ? "player" : "opponent"}`}
      title={active.creature.name}
    >
      {playerTurn ? "Ваш ход" : "Ход врага"}: {active.creature.name}
    </div>
  );
}
