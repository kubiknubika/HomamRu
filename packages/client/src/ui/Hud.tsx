import {
  calendarOf,
  DAILY_MOVEMENT,
  heroChoosingSkill,
  mapSpellsOf,
  townIncome,
  townsOf,
} from "@homamru/core";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { townlessText } from "../game/captions.ts";
import { dayEffects } from "../game/mapSpellTexts.ts";
import {
  activeHero,
  computerToMove,
  daysUntilLimit,
  humanOf,
  limitText,
  sameCell,
  townlessLeft,
} from "../game/view.ts";
import { Dialog, DialogButton } from "./Dialog.tsx";
import type { Session } from "../game/session.ts";
import type { MapNavigator } from "../game/mapNavigation.ts";
import { HudHeroIcon, HudIcon } from "./HudArt.tsx";
import { MapOverview } from "./MapOverview.tsx";
import { HeroWindow } from "./HeroWindow.tsx";
import { LevelWindow } from "./LevelWindow.tsx";
import { Legend } from "./Legend.tsx";
import { MapBook } from "./MapBook.tsx";
import { Messages } from "./Messages.tsx";
import { MapCaption } from "./MapCaption.tsx";
import { ResourceBar } from "./Resources.tsx";
import { TownChoice } from "./TownPortrait.tsx";
import { TownScreen } from "./TownScreen.tsx";

interface HudProps {
  readonly session: Session;
  readonly navigation: MapNavigator;
  readonly onSettings: () => void;
}

/** Интерфейс поверх карты: ресурсы, дата, запас хода, подписи, кнопки героя и конца дня. */
export function Hud({ session, navigation, onSettings }: HudProps) {
  const { state, selection, inspected, notice, townId, townList, multiplayer } =
    useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [heroOpen, setHeroOpen] = useState(false);
  const [mapOverviewOpen, setMapOverviewOpen] = useState(false);
  const mapOverviewButton = useRef<HTMLButtonElement>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const legendButton = useRef<HTMLButtonElement>(null);
  const [bookOpen, setBookOpen] = useState(false);
  const [notesOverflow, setNotesOverflow] = useState(false);
  const notesRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const notes = notesRef.current;
    if (notes === null) return;
    const update = () => setNotesOverflow(notes.scrollHeight > notes.clientHeight + 1);
    const observer = new ResizeObserver(update);
    const watchChildren = () => {
      observer.disconnect();
      observer.observe(notes);
      for (const child of notes.children) observer.observe(child);
      update();
    };
    const changes = new MutationObserver(watchChildren);
    changes.observe(notes, { childList: true, characterData: true, subtree: true });
    watchChildren();
    return () => {
      changes.disconnect();
      observer.disconnect();
    };
  }, []);
  const { month, week, weekday } = calendarOf(state.day);
  const hero = activeHero(state);
  const me = humanOf(state);
  const choosing = heroChoosingSkill(state, me);
  const towns = townsOf(state, me);
  const town = towns.find((candidate) => candidate.id === townId);
  const resources = state.players[me]?.resources;
  const opponentTurn = computerToMove(state);
  const daysLeft = townlessLeft(state);
  const untilLimit = daysUntilLimit(state);
  const effects = hero === undefined ? [] : dayEffects(hero);
  const hasCampaignAlerts = effects.length > 0 || daysLeft !== null || untilLimit !== null;

  return (
    <>
      <div className="hud hud-info">
        {resources !== undefined && <ResourceBar resources={resources} variant="map" />}
        <div className="hud-meta">
          <div className="hud-date">
            <HudIcon id="calendar" />
            <span>
              Месяц {month}, неделя {week}, день {weekday}
            </span>
          </div>
          {hero !== undefined && (
            <div className="hud-movement hud-movement-main">
              <HudIcon id="movement" />
              <span>
                Запас хода: {hero.movement} из {DAILY_MOVEMENT}
              </span>
            </div>
          )}
        </div>
        {hasCampaignAlerts && (
          <div className="hud-alerts">
            {effects.map((line) => (
              <div key={line} className="hud-movement">
                {line}
              </div>
            ))}
            {daysLeft !== null && <div className="hud-townless">{townlessText(daysLeft)}</div>}
            {untilLimit !== null && (
              <div className="hud-movement hud-limit">{limitText(untilLimit)}</div>
            )}
          </div>
        )}
      </div>
      {opponentTurn && (
        <div className="hud hud-opponent">
          {state.players[me]?.eliminated === true && "Вы выбыли — наблюдение. "}
          {state.players.length > 2 ? `Ход игрока ${state.currentPlayer + 1}` : "Ход противника"}
          {multiplayer === undefined ? (
            <button type="button" className="hud-button" onClick={session.skipOpponent}>
              Пропустить
            </button>
          ) : (
            <span className="hud-opponent-wait">Ожидаем ход другого игрока</span>
          )}
        </div>
      )}
      <div
        ref={notesRef}
        className="hud-notes"
        data-overflow={notesOverflow}
        tabIndex={notesOverflow ? 0 : undefined}
        aria-label={notesOverflow ? "Подписи и сообщения карты" : undefined}
      >
        <MapCaption state={state} selection={selection} inspected={inspected} />
        {notice !== null && town === undefined && <Messages notice={notice} />}
      </div>
      <div className="hud-actions">
        <button
          type="button"
          className="hud hud-button"
          ref={legendButton}
          onClick={() => {
            setLegendOpen(true);
          }}
        >
          <HudIcon id="legend" />
          <span>Обозначения</span>
        </button>
        {towns.length > 0 && (
          <button
            type="button"
            className="hud hud-button"
            disabled={opponentTurn}
            onClick={session.openTown}
          >
            <HudIcon id="town" />
            <span>Город</span>
          </button>
        )}
        {hero === undefined ? (
          <div className="hud hud-hint">
            {towns.length > 0 ? "Героя нет: наймите в таверне города" : "Героя нет"}
          </div>
        ) : (
          <button
            type="button"
            className="hud hud-button"
            onClick={() => {
              setHeroOpen(true);
            }}
          >
            <HudHeroIcon key={hero.kind} kind={hero.kind} />
            <span>Герой</span>
          </button>
        )}
        {hero !== undefined && mapSpellsOf(state, hero).length > 0 && (
          <button
            type="button"
            className="hud hud-button"
            disabled={opponentTurn}
            onClick={() => {
              setBookOpen(true);
            }}
          >
            <HudIcon id="spellbook" />
            <span>Колдовать</span>
          </button>
        )}
        <button
          type="button"
          className="hud hud-button hud-end-day"
          disabled={opponentTurn}
          onClick={session.endTurn}
        >
          <HudIcon id="end-day" />
          <span>Конец дня</span>
        </button>
      </div>
      <button
        type="button"
        className="hud hud-button hud-map-overview-trigger"
        ref={mapOverviewButton}
        aria-haspopup="dialog"
        aria-expanded={mapOverviewOpen}
        onClick={() => setMapOverviewOpen(true)}
      >
        <svg className="map-overview-trigger-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m3 5 5-2 8 2 5-2v16l-5 2-8-2-5 2z" />
          <path d="M8 3v16m8-14v16" />
          <circle cx="12" cy="11" r="1.3" />
        </svg>
        <span>Обзор карты</span>
      </button>
      {mapOverviewOpen && (
        <MapOverview
          key={state.map.id}
          state={state}
          navigation={navigation}
          onClose={() => {
            setMapOverviewOpen(false);
            mapOverviewButton.current?.focus();
          }}
        />
      )}
      {legendOpen && (
        <Legend
          state={state}
          onClose={() => {
            setLegendOpen(false);
            legendButton.current?.focus();
          }}
        />
      )}
      {town !== undefined && <TownScreen session={session} town={town} onSettings={onSettings} />}
      {townList && (
        <Dialog title="Ваши города">
          {towns.map((candidate) => {
            const here = hero !== undefined && sameCell(hero, candidate);
            const label = `Клетка (${candidate.x}, ${candidate.y}); золото +${townIncome(state, candidate)} в день; ${here ? "герой здесь" : "героя нет"}`;
            return (
              <TownChoice
                key={candidate.id}
                faction={candidate.faction}
                label={label}
                onClick={() => {
                  session.chooseTown(candidate.id);
                }}
              />
            );
          })}
          <DialogButton label="Закрыть" onClick={session.closeTown} />
        </Dialog>
      )}
      {choosing !== undefined && <LevelWindow session={session} hero={choosing} />}
      {bookOpen && hero !== undefined && !opponentTurn && (
        <MapBook
          session={session}
          state={state}
          hero={hero}
          onClose={() => {
            setBookOpen(false);
          }}
        />
      )}
      {heroOpen && hero !== undefined && (
        <HeroWindow
          state={state}
          hero={hero}
          onClose={() => {
            setHeroOpen(false);
          }}
        />
      )}
    </>
  );
}
