import { Dialog, DialogButton } from "./Dialog.tsx";
import { SceneBanner } from "./SceneBanner.tsx";
import { TEXT } from "./texts.ts";

interface StartScreenProps {
  /** Сохранение сделано другой версией игры и было дополнено. */
  readonly adapted: boolean;
  /** Игрок выбрал «Новая игра» и ещё не подтвердил. */
  readonly confirming: boolean;
  readonly onUpdates: () => void;
  readonly onMultiplayer: () => void;
  readonly onContinue: () => void;
  readonly onAskNew: () => void;
  readonly onNew: () => void;
  readonly onCancel: () => void;
  readonly onBugReport?: () => void;
  readonly onBugTracker?: () => void;
}

/** Одинаковое подтверждение для прочитанной и недоступной партии. */
export function ConfirmNewScreen({
  onNew,
  onCancel,
}: {
  readonly onNew: () => void;
  readonly onCancel: () => void;
}) {
  return (
    <Dialog title="Новая игра" className="new-game-confirmation-dialog">
      <div className="dialog-text">{TEXT.confirm}</div>
      <DialogButton label="Начать заново" onClick={onNew} />
      <DialogButton label="Отмена" onClick={onCancel} />
    </Dialog>
  );
}

/** Окно запуска, когда есть сохранение: продолжить или начать заново. */
export function StartScreen(props: StartScreenProps) {
  return props.confirming ? (
    <ConfirmNewScreen onNew={props.onNew} onCancel={props.onCancel} />
  ) : (
    <Dialog title="Герои Ру" className="start-screen-dialog">
      <SceneBanner kind="menu" />
      {props.adapted && <div className="dialog-text">{TEXT.adapted}</div>}
      <div className="game-menu-actions">
        <DialogButton label="Продолжить" onClick={props.onContinue} />
        <DialogButton label="Новая игра" onClick={props.onAskNew} />
        <DialogButton label="Сетевая игра" onClick={props.onMultiplayer} />
        <DialogButton label="Настройки игры" onClick={props.onUpdates} />
        {props.onBugReport !== undefined && (
          <DialogButton label="Сообщить об ошибке" onClick={props.onBugReport} />
        )}
        {props.onBugTracker !== undefined && (
          <DialogButton label="Мои обращения" onClick={props.onBugTracker} />
        )}
      </div>
    </Dialog>
  );
}

interface ProblemScreenProps {
  /** Сообщение о неудаче с дампом, если она была. */
  readonly note: string | null;
  readonly onNew: () => void;
  readonly onDump: () => void;
  readonly onBugReport?: () => void;
}

/**
 * Окно запуска, когда сохранение есть, а прочитать его не удалось.
 * Отличается от «повреждено»: партия, скорее всего, цела, а сломалось хранилище.
 * Поэтому не «Продолжить» (читать нечего), а честный выбор: новая партия или дамп.
 */
export function UnreadableScreen({
  note,
  onNew,
  onDump,
  onRetry,
  onBugReport,
}: {
  readonly note: string | null;
  readonly onNew: () => void;
  readonly onDump: () => void;
  readonly onRetry: () => void;
  readonly onBugReport?: () => void;
}) {
  return (
    <Dialog title="Герои Ру" className="save-recovery-dialog">
      <div className="dialog-text">{TEXT.unreadable}</div>
      <DialogButton label="Прочитать ещё раз" onClick={onRetry} />
      <DialogButton label="Новая игра" onClick={onNew} />
      <DialogButton label="Сохранить дамп" onClick={onDump} />
      {onBugReport !== undefined && (
        <DialogButton label="Сообщить о проблеме" onClick={onBugReport} />
      )}
      {note !== null && (
        <div className="dialog-text" role="alert">
          {note}
        </div>
      )}
    </Dialog>
  );
}

/** Окно запуска, когда сохранение повреждено. */
export function ProblemScreen({ note, onNew, onDump, onBugReport }: ProblemScreenProps) {
  return (
    <Dialog title="Герои Ру" className="save-recovery-dialog">
      <div className="dialog-text">{TEXT.corrupt}</div>
      <DialogButton label="Новая игра" onClick={onNew} />
      <DialogButton label="Сохранить дамп" onClick={onDump} />
      {onBugReport !== undefined && (
        <DialogButton label="Сообщить о проблеме" onClick={onBugReport} />
      )}
      {note !== null && (
        <div className="dialog-text" role="alert">
          {note}
        </div>
      )}
    </Dialog>
  );
}
