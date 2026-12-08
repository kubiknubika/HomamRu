import { ResourceIcon, useResourceStyle } from "./Resources.tsx";
import { SpellIcon } from "./SpellIcon.tsx";
import { useRef } from "react";
import { CircleNavigation } from "./CircleNavigation.tsx";
import { guildSpells, learnableLevel } from "@homamru/core";
import type { GameState, TownState } from "@homamru/core";
import { bookLine } from "../game/mapSpellTexts.ts";
import type { Session } from "../game/session.ts";
import { bookStatus } from "../game/townTexts.ts";

interface TownGuildProps {
  readonly session: Session;
  readonly state: GameState;
  readonly town: TownState;
}

/** Сколько кругов у гильдии: по уровню на круг, пятого нет (66-rare-resources.md). */
const CIRCLES = [1, 2, 3, 4] as const;

/**
 * Раздел «Гильдия магов»: её заклинания по кругам и покупка книги (64-magic-screen.md).
 * Круг, который герою города не по «Мудрости», помечен: выучить его он пока не может.
 */
export function TownGuild({ session, state, town }: TownGuildProps) {
  const section = useRef<HTMLElement>(null);
  const style = useResourceStyle();
  const known = guildSpells(state, town);
  const hero = state.heroes.find((candidate) => candidate.owner === town.owner);
  const book = bookStatus(state, town);
  const circles = CIRCLES.map((circle) => ({
    circle,
    spells: state.spells.filter((spell) => spell.level === circle && known.includes(spell.id)),
  })).filter(({ spells }) => spells.length > 0);
  const jump = (anchor: string) => {
    const root = section.current;
    const container = root?.closest<HTMLElement>(".town-body");
    const target = root?.querySelector<HTMLElement>(`[data-guild-anchor="${anchor}"]`);
    if (container !== null && container !== undefined && target !== null && target !== undefined) {
      container.scrollTop +=
        target.getBoundingClientRect().top - container.getBoundingClientRect().top;
    }
  };
  return (
    <section ref={section} className="town-section" data-town-section="guild">
      <h2 className="town-heading">Гильдия магов</h2>
      <CircleNavigation
        levels={circles.map(({ circle }) => circle)}
        label="Круги гильдии"
        onChoose={(circle) => jump(String(circle))}
        onBook={() => jump("book")}
      />
      {circles.map(({ circle, spells }) => {
        const closed = hero !== undefined && circle > learnableLevel(hero);
        return (
          <div key={circle} className="guild-circle" data-guild-anchor={circle}>
            <div className="town-row-text guild-circle-heading">
              <b>Круг {circle}</b>
              {closed && <span className="town-reason"> — герою нужна «Мудрость»</span>}
            </div>
            {spells.map((spell) => (
              <div key={spell.id} className="town-dim spell-content guild-spell">
                <SpellIcon id={spell.id} name={spell.name} />
                <span>{bookLine(spell, hero ?? { spellPower: 1, skills: [] })}</span>
              </div>
            ))}
          </div>
        );
      })}
      <div className="town-row" data-guild-anchor="book">
        <div className="town-row-text">
          <b>Книга заклинаний</b>
          {book.kind === "text" && <div className="town-reason">{book.text}</div>}
        </div>
        {book.kind === "buy" && (
          <button
            type="button"
            className="town-button town-go town-resource-button"
            onClick={session.buyBook}
          >
            <ResourceIcon key={style} resource="gold" style={style} /> Купить книгу — {book.price}{" "}
            золота
          </button>
        )}
      </div>
    </section>
  );
}
