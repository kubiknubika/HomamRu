import type { GameState, TownState } from "@homamru/core";
import { creatureName, heroName } from "../game/captions.ts";
import type { Session } from "../game/session.ts";
import { armyText } from "../game/townTexts.ts";
import { ResourceIcon, useResourceStyle } from "./Resources.tsx";
import { HeroStatPicture } from "./HeroStat.tsx";
import { CreaturePortrait } from "./CreaturePortrait.tsx";
import { HeroFace } from "./HeroFace.tsx";

interface TownTavernProps {
  readonly session: Session;
  readonly state: GameState;
  readonly town: TownState;
}

/** Раздел «Таверна»: два героя и наём, когда своего героя нет (32-hero-hire.md). */
export function TownTavern({ session, state, town }: TownTavernProps) {
  const style = useResourceStyle();
  const player = state.players[town.owner];
  const hasHero = state.heroes.some((hero) => hero.owner === town.owner);
  const { price } = state.tavern;
  const lack = price - (player?.resources.gold ?? 0);
  return (
    <section className="town-section" data-town-section="tavern">
      <h2 className="town-heading">Таверна</h2>
      {hasHero && <div className="town-dim">У вас уже есть герой</div>}
      {(player?.tavern ?? []).map((offer, index) => {
        const kind = state.heroKinds.find((candidate) => candidate.id === offer.kind);
        return (
          <div key={offer.kind} className="town-row tavern-offer">
            <div className="tavern-person">
              <HeroFace
                kind={offer.kind}
                name={heroName(state, offer.kind)}
                className="tavern-portrait"
              />
              <div className="town-row-text">
                <b>{heroName(state, offer.kind)}</b>
                <div className="town-dim tavern-stats">
                  <span>
                    <HeroStatPicture id="attack" />
                    атака {kind?.attack ?? 0}
                  </span>
                  ,{" "}
                  <span>
                    <HeroStatPicture id="defense" />
                    защита {kind?.defense ?? 0}
                  </span>
                </div>
                <div className="town-dim">армия: {armyText(state, offer.army)}</div>
                <div className="tavern-army-art" aria-hidden="true">
                  {offer.army.map((stack, stackIndex) => (
                    // В предложении отряды идентифицируются позицией, а не видом.
                    // oxlint-disable-next-line react/no-array-index-key
                    <CreaturePortrait
                      key={`${stackIndex}:${stack.creature}`}
                      id={stack.creature}
                      name={creatureName(state, stack.creature)}
                    />
                  ))}
                </div>
                {!hasHero && lack > 0 && (
                  <div className="town-reason">не хватает: золото {lack}</div>
                )}
              </div>
            </div>
            {!hasHero && (
              <button
                type="button"
                className="town-button town-go town-resource-button"
                disabled={lack > 0}
                onClick={() => {
                  session.hireHero(index);
                }}
              >
                <ResourceIcon key={style} resource="gold" style={style} /> Нанять — {price} золота
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
