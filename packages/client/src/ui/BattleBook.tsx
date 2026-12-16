import { HudIcon } from "./HudArt.tsx";
import { SpellIcon } from "./SpellIcon.tsx";
import type { BattleState } from "@homamru/core";
import { useRef, useState } from "react";
import { bookButton, bookCircles, spellLine } from "../battle/battleSpells.ts";
import { CircleNavigation } from "./CircleNavigation.tsx";
import { Dialog, DialogButton } from "./Dialog.tsx";

interface BattleBookProps {
  readonly state: BattleState;
  readonly side: 0 | 1;
  /** Сейчас ход отряда игрока и показ событий закончен. */
  readonly myTurn: boolean;
  /** Игрок выбрал заклинание: дальше он выбирает цель на поле. */
  readonly onChoose: (spell: string) => void;
}

/**
 * Кнопка «Книга» с маной героя и окно со списком заклинаний
 * (docs/mechanics/64-magic-screen.md). Кнопки нет, если колдовать некому.
 */
export function BattleBook({ state, side, myTurn, onChoose }: BattleBookProps) {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const button = bookButton(state, side, myTurn);
  const hero = state.sides[side].hero;
  if (button === null || hero === null) {
    return null;
  }
  const circles = bookCircles(hero.spells);
  return (
    <>
      <button
        type="button"
        className="battle-button battle-book"
        disabled={button.reason !== null}
        title={button.reason ?? undefined}
        onClick={() => {
          setOpen(true);
        }}
      >
        <span className="battle-action-label">
          <HudIcon id="spellbook" />
          <span>Книга {button.mana}</span>
        </span>
        {button.reason !== null && <span className="battle-book-reason">{button.reason}</span>}
      </button>
      {open && (
        <Dialog
          title={`Книга заклинаний — мана ${hero.mana}`}
          className="magic-book-dialog battle-field-dialog"
        >
          <CircleNavigation
            levels={circles.map(({ level }) => level)}
            label="Круги заклинаний"
            onChoose={(level) => {
              const container = list.current;
              const circle = container?.querySelector<HTMLElement>(
                `[data-spell-circle="${level}"]`,
              );
              if (
                container !== null &&
                container !== undefined &&
                circle !== null &&
                circle !== undefined
              ) {
                container.scrollTop +=
                  circle.getBoundingClientRect().top - container.getBoundingClientRect().top;
              }
            }}
          />
          <div ref={list} className="dialog-text battle-journal battle-book-list">
            {circles.map(({ level, spells }) => (
              <section key={level} data-spell-circle={level}>
                <div className="spell-circle">{level}-й круг</div>
                {spells.map((spell) => (
                  <button
                    key={spell.id}
                    type="button"
                    className="spell-row"
                    disabled={spell.cost > hero.mana}
                    onClick={() => {
                      setOpen(false);
                      onChoose(spell.id);
                    }}
                  >
                    <span className="spell-content">
                      <SpellIcon id={spell.id} name={spell.name} />
                      <span>{spellLine(spell, hero)}</span>
                    </span>
                  </button>
                ))}
              </section>
            ))}
          </div>
          <DialogButton
            label="Закрыть"
            onClick={() => {
              setOpen(false);
            }}
          />
        </Dialog>
      )}
    </>
  );
}
