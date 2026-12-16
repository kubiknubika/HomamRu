import type { HeroState } from "@homamru/core";
import { useSyncExternalStore } from "react";
import { levelTitle, skillButton } from "../game/levelTexts.ts";
import type { Session } from "../game/session.ts";
import { Dialog } from "./Dialog.tsx";
import { LevelIntro } from "./LevelIntro.tsx";
import { SkillIcon } from "./SkillIcon.tsx";

interface LevelWindowProps {
  readonly session: Session;
  /** Герой игрока, которому предложены навыки. */
  readonly hero: HeroState;
}

/**
 * Окно нового уровня: игрок выбирает один из предложенных навыков
 * (docs/mechanics/65-hero-skills.md). Кнопки «Закрыть» нет: без выбора игра не продолжается.
 */
export function LevelWindow({ session, hero }: LevelWindowProps) {
  const { levelUps, state } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  return (
    <Dialog title={levelTitle(hero)} className="level-up-dialog">
      <LevelIntro state={state} hero={hero} levelUps={levelUps} />
      {hero.skillOffer.map((skill) => {
        const label = skillButton(hero, skill);
        return (
          <button
            type="button"
            className="dialog-button"
            key={skill}
            onClick={() => {
              session.chooseSkill(skill);
            }}
          >
            <span className="spell-content">
              <SkillIcon id={skill} name={label} />
              <span>{label}</span>
            </span>
          </button>
        );
      })}
    </Dialog>
  );
}
