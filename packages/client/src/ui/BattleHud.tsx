import { HudIcon } from "./HudArt.tsx";
import type { BattleSummary } from "../game/messages.ts";
import { activeStackOf, canShoot, findStack, turnQueue } from "@homamru/core";
import type { BattleResult } from "@homamru/core";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { describeStack } from "../battle/battleLog.ts";
import { shotNote } from "../battle/battleSiege.ts";
import { playerStack } from "../battle/battleSession.ts";
import type { BattleSelection, BattleSession } from "../battle/battleSession.ts";
import { BattleBook } from "./BattleBook.tsx";
import { BattleQueueChip } from "./BattleQueueChip.tsx";
import { BattleTurnLabel } from "./BattleTurn.tsx";
import { BattleLosses, BattleRewards } from "./BattleResults.tsx";
import { BattleLegend } from "./BattleLegend.tsx";
import { BattleInspect } from "./BattleInspect.tsx";
import { BattleStatus } from "./BattleStatus.tsx";
import { SceneBanner } from "./SceneBanner.tsx";
import { SpellIcon } from "./SpellIcon.tsx";
import { Dialog, DialogButton } from "./Dialog.tsx";

interface BattleHudProps {
  readonly battle: BattleSession;
  /** Закрывает бой и возвращает на карту. */
  readonly onClose: () => void;
  readonly onSettings: () => void;
  /**
   * Итог боя внутри партии: опыт и уровни. У такого боя нельзя закрыть экран посреди боя.
   * У проверочного боя итога нет.
   */
  readonly summary?: BattleSummary | null | undefined;
  /** Бой идёт внутри партии, а не отдельно от неё. */
  readonly inGame?: boolean | undefined;
}

/** Сколько ближайших отрядов показывает очередь ходов; что не влезло по ширине — обрезается. */
const QUEUE_LENGTH = 14;

function isPortrait(): boolean {
  return window.innerHeight > window.innerWidth;
}

/** Следит, не выше ли окно, чем шире: бой идёт только в альбомной ориентации. */
function usePortrait(): boolean {
  const [portrait, setPortrait] = useState(isPortrait);
  useEffect(() => {
    const update = (): void => {
      setPortrait(isPortrait());
    };
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
    };
  }, []);
  return portrait;
}

function hintOf(selection: BattleSelection | null, wall: string): string | null {
  if (selection === null || selection.kind === "move") {
    return null;
  }
  if (selection.kind === "spell") {
    if (selection.hint !== undefined) {
      return selection.hint;
    }
    return selection.preview === null
      ? `${selection.name}: выберите цель — отряд в зелёном или красном кольце.`
      : `${selection.name} — ${selection.preview}. Коснитесь отряда ещё раз.`;
  }
  const { min, max } = selection.damage;
  const damage = min === max ? `${min}` : `от ${min} до ${max}`;
  if (selection.kind === "shoot") {
    return `Выстрел: урон ${damage}.${wall} Коснитесь врага ещё раз.`;
  }
  return selection.from === null
    ? `Удар: урон ${damage}. Выберите красную клетку, откуда бить.`
    : `Удар: урон ${damage}. Коснитесь оранжевой клетки или врага ещё раз.`;
}

function reasonOf(result: BattleResult, playerSide: 0 | 1): string {
  const won = result.winner === playerSide;
  if (result.reason === "bothDestroyed") {
    return "Обе армии погибли. Победителя нет.";
  }
  if (result.reason === "fled") {
    return won ? "Противник бежал." : "Вы бежали с поля боя.";
  }
  return won ? "Армия противника уничтожена." : "Ваша армия уничтожена.";
}

/** Интерфейс поверх поля боя: очередь ходов, кнопки, журнал, окна. */
export function BattleHud(props: BattleHudProps) {
  const { battle, onClose, onSettings, summary, inGame = false } = props;
  const snapshot = useSyncExternalStore(battle.subscribe, battle.getSnapshot);
  const [confirmFlee, setConfirmFlee] = useState(false);
  const [journal, setJournal] = useState(false);
  const [legend, setLegend] = useState(false);
  const legendButton = useRef<HTMLButtonElement>(null);
  const portrait = usePortrait();
  const { state, selection, locked, log, history, inspected, note, playerSide } = snapshot;
  // Когда обе армии погибли, победителя нет: окно — как при поражении.
  const won = state.result?.winner === playerSide && state.result.reason !== "bothDestroyed";

  if (portrait) {
    return (
      <Dialog title="Поверните устройство">
        <div className="dialog-text">Бой идёт только в альбомной ориентации.</div>
        <DialogButton label="Настройки игры" onClick={onSettings} />
        {!inGame && <DialogButton label="Закрыть бой" onClick={onClose} />}
      </Dialog>
    );
  }

  const me = playerStack(snapshot);
  const active = activeStackOf(state);
  const queue = turnQueue(state).slice(0, QUEUE_LENGTH);
  const inspectedStack = inspected === null ? undefined : findStack(state, inspected);
  // Строка над панелью: рассматриваемый отряд, подсказка к выбору, подсказка стрелку, журнал.
  const shooterHint =
    me !== undefined && canShoot(state, me)
      ? `${me.creature.name} — стрелок, выстрелов ${me.shots}: коснитесь врага в красном кольце.`
      : null;
  const status =
    (inspectedStack === undefined ? null : describeStack(state, inspectedStack)) ??
    note ??
    hintOf(
      selection,
      me !== undefined && selection?.kind === "shoot"
        ? shotNote(state, me, selection.targetId)
        : "",
    ) ??
    shooterHint ??
    log;

  return (
    <>
      {inspectedStack !== undefined && (
        <BattleInspect key={inspectedStack.id} state={state} stack={inspectedStack} />
      )}
      <BattleStatus
        text={status}
        selection={selection}
        inspecting={inspectedStack !== undefined}
        note={note}
      />
      <div className="battle-bar">
        <div className="battle-round">
          Раунд {state.round}
          {active !== undefined && <BattleTurnLabel active={active} playerSide={playerSide} />}
        </div>
        <div className="battle-queue">
          {queue.map((id, index) => {
            const stack = findStack(state, id);
            return stack === undefined ? null : (
              <BattleQueueChip
                key={`${id}:${stack.creature.id}`}
                stack={stack}
                active={index === 0}
                onInspect={() => {
                  battle.inspectCell(stack);
                }}
              />
            );
          })}
        </div>
        <button
          type="button"
          className="battle-button battle-settings"
          onClick={onSettings}
          aria-label="Настройки игры"
        >
          ⚙
        </button>
        <button
          type="button"
          className="battle-button"
          onClick={() => {
            setJournal(true);
          }}
        >
          <span className="battle-action-label">
            <HudIcon id="battle-journal" />
            <span>Журнал</span>
          </span>
        </button>
        <button
          type="button"
          className="battle-button"
          ref={legendButton}
          disabled={locked}
          onClick={() => setLegend(true)}
        >
          <span className="battle-action-label">
            <HudIcon id="legend" />
            <span>Обозначения</span>
          </span>
        </button>
        {selection?.kind === "spell" ? (
          <button type="button" className="battle-button" onClick={battle.cancel}>
            <span className="battle-action-label">
              <HudIcon id="battle-cancel" />
              <span>Отмена</span>
            </span>
          </button>
        ) : (
          <BattleBook
            state={state}
            side={playerSide}
            myTurn={me !== undefined}
            onChoose={battle.chooseSpell}
          />
        )}
        <button
          type="button"
          className="battle-button"
          disabled={me === undefined || me.turn !== "ready"}
          onClick={battle.wait}
        >
          <span className="battle-action-label">
            <HudIcon id="battle-wait" />
            <span>Ждать</span>
          </span>
        </button>
        <button
          type="button"
          className="battle-button"
          disabled={me === undefined}
          onClick={battle.defend}
        >
          <span className="battle-action-label">
            <HudIcon id="battle-defend" />
            <span>Защищаться</span>
          </span>
        </button>
        <button
          type="button"
          className="battle-button"
          disabled={me === undefined || state.sides[playerSide].hero === null}
          onClick={() => {
            setConfirmFlee(true);
          }}
        >
          <span className="battle-action-label">
            <HudIcon id="battle-flee" />
            <span>Бежать</span>
          </span>
        </button>
      </div>
      {selection?.kind === "spell" && selection.confirm === true && (
        <Dialog title={selection.confirmTitle ?? "Заденет ваши отряды"} className="battle-danger">
          <div className="dialog-text spell-content">
            <SpellIcon key={selection.spell} id={selection.spell} name={selection.name} />
            <span>
              {selection.name}: {selection.preview}. Колдовать?
            </span>
          </div>
          <DialogButton label="Колдовать" onClick={battle.confirmCast} />
          <DialogButton label="Отмена" onClick={battle.cancel} />
        </Dialog>
      )}
      {confirmFlee && (
        <Dialog title="Бежать?" className="battle-danger">
          <div className="dialog-text">Бой будет проигран, армия потеряна.</div>
          <DialogButton
            label="Бежать"
            onClick={() => {
              setConfirmFlee(false);
              battle.flee();
            }}
          />
          <DialogButton
            label="Остаться"
            onClick={() => {
              setConfirmFlee(false);
            }}
          />
        </Dialog>
      )}
      {legend && (
        <BattleLegend
          onClose={() => {
            setLegend(false);
            legendButton.current?.focus();
          }}
        />
      )}
      {journal && (
        <Dialog title="Журнал боя" className="battle-field-dialog">
          <div className="dialog-text battle-journal">
            {history.length === 0 && "Ходов ещё не было."}
            {history.map((line, index) => (
              // Строки журнала только добавляются в конец и срезаются с начала.
              <div key={`${history.length - index}:${line}`}>{line}</div>
            ))}
          </div>
          <DialogButton
            label="Закрыть"
            onClick={() => {
              setJournal(false);
            }}
          />
        </Dialog>
      )}
      {state.result !== null && !locked && (
        <Dialog title={won ? "Победа" : "Поражение"} className={won ? "victory" : "defeat"}>
          <SceneBanner kind={won ? "victory" : "defeat"} />
          <div className="dialog-text">{reasonOf(state.result, playerSide)}</div>
          <BattleLosses state={state} side={playerSide} mine />
          <BattleLosses state={state} side={playerSide === 0 ? 1 : 0} mine={false} />
          {won && summary?.enemyHeroDefeated === true && (
            <div className="dialog-text">Герой противника побеждён</div>
          )}
          {won && summary !== null && summary !== undefined && <BattleRewards summary={summary} />}
          <DialogButton label="Закрыть" onClick={onClose} />
        </Dialog>
      )}
    </>
  );
}
