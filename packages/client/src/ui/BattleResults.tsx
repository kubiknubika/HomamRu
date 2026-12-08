import { isMachine } from "@homamru/core";
import type { BattleState } from "@homamru/core";
import { lostCount } from "../battle/battleLog.ts";
import type { BattleSummary } from "../game/messages.ts";
import { BattlePortrait } from "./BattlePortrait.tsx";
import { HeroStat } from "./HeroStat.tsx";

/** Потери показаны текстом; боевые рисунки необязательны. */
export function BattleLosses({
  state,
  side,
  mine,
}: {
  readonly state: BattleState;
  readonly side: 0 | 1;
  readonly mine: boolean;
}) {
  return (
    <div className="dialog-text battle-losses">
      <b>{mine ? "Ваши потери" : "Потери противника"}</b>
      {state.stacks
        .filter((stack) => stack.side === side && !isMachine(stack))
        .map((stack) => (
          <div key={stack.id} className="battle-loss-row">
            <BattlePortrait
              key={stack.creature.id}
              id={stack.creature.id}
              name={stack.creature.name}
            />
            <span>
              {stack.creature.name}: {lostCount(state, stack)} из {stack.initialCount}
            </span>
          </div>
        ))}
    </div>
  );
}

/** Награда из событий партии; проверочный бой не выдаёт её. */
export function BattleRewards({ summary }: { readonly summary: BattleSummary }) {
  return (
    <div className="dialog-text">
      <HeroStat id="experience">Опыт: +{summary.experience}</HeroStat>
      {summary.levels.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  );
}
