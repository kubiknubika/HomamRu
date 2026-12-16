import { useState } from "react";
import type { BattleSelection } from "../battle/battleSession.ts";
import { Dialog, DialogButton } from "./Dialog.tsx";
import { SpellIcon } from "./SpellIcon.tsx";

/** Значок сопровождает только видимую подсказку выбора, не заменяя её текст. */
export function BattleStatus({
  text,
  selection,
  inspecting,
  note,
}: {
  readonly text: string;
  readonly selection: BattleSelection | null;
  readonly inspecting: boolean;
  readonly note: string | null;
}) {
  const [details, setDetails] = useState<{
    text: string;
    spell: { spell: string; name: string } | null;
  } | null>(null);
  const spell = !inspecting && note === null && selection?.kind === "spell" ? selection : null;
  return (
    <>
      <div className="battle-log" title={text}>
        {spell !== null && <SpellIcon key={spell.spell} id={spell.spell} name={spell.name} />}
        <span className="battle-log-text">{text}</span>
        {text !== "" && (
          <button
            type="button"
            className="battle-status-more"
            aria-label="Полная строка боя"
            onClick={() => setDetails({ text, spell })}
          >
            …
          </button>
        )}
      </div>
      {details !== null && (
        <Dialog title="Строка боя" className="battle-field-dialog">
          <div className="dialog-text spell-content">
            {details.spell !== null && (
              <SpellIcon
                key={details.spell.spell}
                id={details.spell.spell}
                name={details.spell.name}
              />
            )}
            <span>{details.text}</span>
          </div>
          <DialogButton label="Закрыть" onClick={() => setDetails(null)} />
        </Dialog>
      )}
    </>
  );
}
