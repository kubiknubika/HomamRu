import type { GameState, HeroState } from "@homamru/core";
import { heroName } from "../game/captions.ts";
import { levelGain, levelText } from "../game/levelTexts.ts";
import type { LevelUp } from "../game/sessionTypes.ts";
import { HeroFace } from "./HeroFace.tsx";
import { HeroStat } from "./HeroStat.tsx";

/** Сохранение может не содержать событие роста: текст выбора тогда остаётся без значка. */
export function LevelIntro({
  state,
  hero,
  levelUps,
}: {
  readonly state: GameState;
  readonly hero: HeroState;
  readonly levelUps: readonly LevelUp[];
}) {
  const gained = levelGain(hero, levelUps);
  const statId = gained?.stat === "spellPower" ? "spell-power" : gained?.stat;
  const name = heroName(state, hero.kind);
  return (
    <div className="level-intro dialog-text">
      <HeroFace key={hero.kind} kind={hero.kind} name={name} className="level-portrait" />
      <div>
        <strong>{name}</strong>
        {statId === undefined ? (
          <div>{levelText(hero, levelUps)}</div>
        ) : (
          <HeroStat id={statId}>{levelText(hero, levelUps)}</HeroStat>
        )}
      </div>
    </div>
  );
}
