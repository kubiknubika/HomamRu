import type { BattleState, StackState } from "@homamru/core";
import { useState } from "react";
import { describeStackParts } from "../battle/battleLog.ts";
import { BattlePortrait } from "./BattlePortrait.tsx";
import { Dialog, DialogButton } from "./Dialog.tsx";
import { SpellIcon } from "./SpellIcon.tsx";

/** Тот же состав характеристик, что в строке боя, но с переносами и значками эффектов. */
export function BattleInspectDetails({
  state,
  stack,
}: {
  readonly state: BattleState;
  readonly stack: StackState;
}) {
  const parts = describeStackParts(state, stack);
  return (
    <div className="battle-inspect-details">
      <div className="battle-inspect-header">
        <BattlePortrait key={stack.creature.id} id={stack.creature.id} name={stack.creature.name} />
        <div>
          <strong>{stack.creature.name}</strong>
          <div>
            Сторона {stack.side + 1} · {stack.count}
          </div>
        </div>
      </div>
      <div className="battle-inspect-parts">
        {parts.map((part, index) => (
          // Состав и порядок пунктов определяются describeStackParts.
          // oxlint-disable-next-line react/no-array-index-key
          <div
            key={index}
            className={
              stack.effects.length > 0 && index === parts.length - 1
                ? "battle-inspect-effect-text"
                : undefined
            }
          >
            {part}
          </div>
        ))}
      </div>
      {stack.effects.length > 0 && (
        <div className="battle-inspect-effects" aria-hidden="true">
          {stack.effects.map((effect, index) => (
            // Эффекты могут иметь одинаковые названия, позиция различает их.
            // oxlint-disable-next-line react/no-array-index-key
            <SpellIcon key={`${effect.spell}:${index}`} id={effect.spell} name={effect.name} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Карточка не перехватывает поле, кроме кнопки подробного просмотра. */
export function BattleInspect({
  state,
  stack,
}: {
  readonly state: BattleState;
  readonly stack: StackState;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={`battle-inspected battle-inspected-${stack.side}`}>
        <BattlePortrait key={stack.creature.id} id={stack.creature.id} name={stack.creature.name} />
        <div>
          <strong>{stack.creature.name}</strong>
          <div>
            Сторона {stack.side + 1} · {stack.count}
          </div>
          <button type="button" className="battle-inspect-more" onClick={() => setOpen(true)}>
            Подробнее
          </button>
        </div>
      </div>
      {open && (
        <Dialog title="Отряд в бою" className="battle-inspect-dialog battle-field-dialog">
          <BattleInspectDetails state={state} stack={stack} />
          <DialogButton label="Закрыть" onClick={() => setOpen(false)} />
        </Dialog>
      )}
    </>
  );
}
