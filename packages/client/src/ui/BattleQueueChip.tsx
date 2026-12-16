import type { StackState } from "@homamru/core";
import { BattlePortrait } from "./BattlePortrait.tsx";

/** Портрет отряда и число; буква остаётся на месте, если рисунок недоступен. */
export function BattleQueueChip({
  stack,
  active,
  onInspect,
}: {
  readonly stack: StackState;
  readonly active: boolean;
  readonly onInspect: () => void;
}) {
  const label = `${stack.creature.name}, сторона ${stack.side + 1}, ${stack.count}`;
  return (
    <button
      type="button"
      className={`battle-chip battle-chip-${stack.side}${active ? " battle-chip-active" : ""}`}
      title={label}
      aria-label={`Рассмотреть: ${label}`}
      onClick={onInspect}
    >
      <BattlePortrait key={stack.creature.id} id={stack.creature.id} name={stack.creature.name} />
      <span className="battle-chip-count">{stack.count}</span>
    </button>
  );
}
