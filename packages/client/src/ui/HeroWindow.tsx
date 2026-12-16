import { useRef } from "react";
import { SpellIcon } from "./SpellIcon.tsx";
import { SkillIcon } from "./SkillIcon.tsx";
import { experienceForLevel, formatSkills, MAX_LEVEL, maxMana } from "@homamru/core";
import type { GameState, HeroState } from "@homamru/core";
import { bookLine } from "../game/mapSpellTexts.ts";
import { creatureName, heroName } from "../game/captions.ts";
import { Dialog, DialogButton } from "./Dialog.tsx";
import { CreaturePortrait } from "./CreaturePortrait.tsx";
import { HeroFace } from "./HeroFace.tsx";
import { HeroStat } from "./HeroStat.tsx";

interface HeroWindowProps {
  readonly state: GameState;
  readonly hero: HeroState;
  readonly onClose: () => void;
}

/**
 * Окно героя: уровень, опыт, характеристики, мана, навыки, книга, армия
 * (docs/mechanics/24-map-screen.md, 64-magic-screen.md, 65-hero-skills.md).
 */
export function HeroWindow({ state, hero, onClose }: HeroWindowProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const next = hero.level >= MAX_LEVEL ? undefined : experienceForLevel(hero.level + 1);
  const levelStart = experienceForLevel(hero.level);
  const left = next === undefined ? null : next - hero.experience;
  const progress =
    next === undefined || levelStart === undefined
      ? undefined
      : Math.floor(
          Math.max(0, Math.min(100, ((hero.experience - levelStart) / (next - levelStart)) * 100)),
        );
  return (
    <Dialog ref={dialog} title={`Герой: ${heroName(state, hero.kind)}`} className="hero-dialog">
      <nav ref={navigation} className="hero-navigation" aria-label="Разделы героя">
        {(
          [
            ["stats", "Показатели"],
            ["skills", "Навыки"],
            ["book", "Книга"],
            ["army", "Армия"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="hero-nav-button"
            onClick={() => {
              const container = dialog.current;
              const section = container?.querySelector<HTMLElement>(`[data-hero-section="${id}"]`);
              if (
                container !== null &&
                container !== undefined &&
                section !== null &&
                section !== undefined
              ) {
                if (id === "stats") {
                  container.scrollTop = 0;
                  return;
                }
                container.scrollTop +=
                  section.getBoundingClientRect().top -
                  container.getBoundingClientRect().top -
                  (navigation.current?.offsetHeight ?? 0) -
                  26;
              }
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="hero-overview" data-hero-section="stats">
        <HeroFace key={hero.kind} kind={hero.kind} name={heroName(state, hero.kind)} />
        <div className="dialog-text hero-stats">
          <HeroStat id="level">Уровень: {hero.level}</HeroStat>
          <HeroStat id="experience">Опыт: {hero.experience}</HeroStat>
          <HeroStat id="next-level">
            {left === null ? "Уровень наибольший" : `До следующего уровня: ${left}`}
          </HeroStat>
          <HeroStat id="attack">Атака: {hero.attack}</HeroStat>
          <HeroStat id="defense">Защита: {hero.defense}</HeroStat>
          <HeroStat id="spell-power">Сила магии: {hero.spellPower}</HeroStat>
          <HeroStat id="knowledge">Знание: {hero.knowledge}</HeroStat>
          <HeroStat id="mana">
            Мана: {hero.mana} из {maxMana(hero)}
          </HeroStat>
        </div>
        {progress !== undefined && (
          <div
            className="hero-xp-progress"
            role="progressbar"
            aria-label="Прогресс до следующего уровня"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-valuetext={`Опыт: ${hero.experience}; до следующего уровня осталось ${left ?? 0}`}
          >
            <span
              className="hero-xp-progress-fill"
              aria-hidden="true"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>
      <div className="hero-details">
        <div className="dialog-text hero-card" data-hero-section="skills">
          <b>Навыки</b>
          {hero.skills.length === 0 && <div>Навыков нет</div>}
          {hero.skills.map((skill) => {
            const line = formatSkills([skill])[0] ?? "";
            return (
              <div key={skill.id} className="spell-content">
                <SkillIcon id={skill.id} name={line} />
                <span>{line}</span>
              </div>
            );
          })}
        </div>
        <div className="dialog-text battle-journal hero-card" data-hero-section="book">
          <b>Книга заклинаний</b>
          {!hero.book && <div>Книги нет</div>}
          {hero.book && hero.spells.length === 0 && <div>Заклинаний нет</div>}
          {hero.book &&
            state.spells
              .filter((spell) => hero.spells.includes(spell.id))
              .map((spell) => (
                <div key={spell.id} className="spell-content">
                  <SpellIcon id={spell.id} name={spell.name} />
                  <span>{bookLine(spell, hero)}</span>
                </div>
              ))}
        </div>
        <div className="dialog-text hero-card" data-hero-section="army">
          <b>Армия</b>
          {hero.army.map((stack, index) => (
            // Отряды армии различаются только местом в списке.
            // oxlint-disable-next-line react/no-array-index-key
            <div key={index} className="hero-army-row">
              <CreaturePortrait
                key={stack.creature}
                id={stack.creature}
                name={creatureName(state, stack.creature)}
              />
              <span>
                {creatureName(state, stack.creature)}: {stack.count}
              </span>
            </div>
          ))}
        </div>
      </div>
      <DialogButton label="Закрыть" onClick={onClose} />
    </Dialog>
  );
}
