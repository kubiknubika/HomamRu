import type { TrialKind } from "../battle/trialBattle.ts";
import { mapLabel } from "../game/maps.ts";
import type { Ending } from "../game/view.ts";
import { Dialog, DialogButton } from "./Dialog.tsx";
import { SceneBanner } from "./SceneBanner.tsx";
import { NoticeDialog } from "./NoticeDialog.tsx";
import { TEXT } from "./texts.ts";

/** Окно поверх карты. */
export type Overlay =
  | { readonly kind: "none" }
  | { readonly kind: "menu" }
  /** Подтверждение новой игры на карте с данным номером. */
  | { readonly kind: "confirmNew"; readonly mapIndex: number }
  | { readonly kind: "notice"; readonly text: string; readonly offerDump: boolean };

export const NO_OVERLAY: Overlay = { kind: "none" };

const doNothing = (): void => {};

interface GameDialogsProps {
  readonly overlay: Overlay;
  readonly slowSave: boolean;
  /** Чем кончилась партия; `null` — партия идёт. */
  readonly ending: Ending | null;
  /** Номер карты текущей партии. */
  readonly mapIndex: number;
  readonly setOverlay: (overlay: Overlay) => void;
  readonly onNew: (mapIndex: number) => void;
  readonly onTrial: (kind: TrialKind) => void;
  readonly onDump: () => void;
  readonly onUpdates: () => void;
  readonly onMultiplayer: () => void;
  readonly onBugReport?: () => void;
  readonly onBugTracker?: () => void;
}

/** Окна поверх карты: меню, подтверждение новой игры, сообщение, «Победа» и «Поражение». */
export function GameDialogs(props: GameDialogsProps) {
  const {
    overlay,
    slowSave,
    ending,
    mapIndex,
    setOverlay,
    onNew,
    onTrial,
    onDump,
    onUpdates,
    onMultiplayer,
    onBugReport = doNothing,
    onBugTracker = doNothing,
  } = props;
  function close(): void {
    setOverlay(NO_OVERLAY);
  }
  if (overlay.kind === "menu") {
    return (
      <Dialog title="Меню" className="game-menu-dialog">
        <SceneBanner kind="menu" />
        <div className="game-menu-actions">
          <DialogButton label="Вернуться в игру" onClick={close} />
          <DialogButton
            label="Новая игра"
            onClick={() => {
              setOverlay({ kind: "confirmNew", mapIndex });
            }}
          />
          <DialogButton
            label="Проверочный бой"
            onClick={() => {
              onTrial("field");
            }}
          />
          <DialogButton
            label="Проверочная осада"
            onClick={() => {
              onTrial("siege");
            }}
          />
          <DialogButton label="Сетевая игра" onClick={onMultiplayer} />
          <DialogButton label="Настройки игры" onClick={onUpdates} />
          <DialogButton
            label="Сохранить дамп"
            onClick={() => {
              close();
              onDump();
            }}
          />
          <DialogButton label="Сообщить об ошибке" onClick={onBugReport} />
          <DialogButton label="Мои обращения" onClick={onBugTracker} />
        </div>
      </Dialog>
    );
  }
  if (overlay.kind === "confirmNew") {
    return (
      <Dialog title="Новая игра" className="new-game-confirmation-dialog">
        <div className="dialog-text">
          {TEXT.confirm} Карта: {mapLabel(overlay.mapIndex)}.
        </div>
        <DialogButton
          label="Начать заново"
          onClick={() => {
            onNew(overlay.mapIndex);
          }}
        />
        <DialogButton label="Отмена" onClick={close} />
      </Dialog>
    );
  }
  if (overlay.kind === "notice") {
    return <NoticeDialog overlay={overlay} setOverlay={setOverlay} slowSave={slowSave} />;
  }
  if (ending === null) {
    return null;
  }
  // Единственный выход из оконченной партии (43-opponent-screen.md, «Конец партии»).
  const reason =
    ending.reason === "time"
      ? TEXT.timeLimit
      : ending.kind === "victory"
        ? TEXT.victory
        : ending.reason === "townless"
          ? TEXT.defeatTownless
          : TEXT.defeatNothing;
  return (
    <Dialog title={ending.kind === "victory" ? "Победа" : "Поражение"} className={ending.kind}>
      <SceneBanner kind={ending.kind} />
      <div className="dialog-text">{reason}</div>
      {ending.kind === "defeat" && ending.winner !== undefined && (
        <div className="dialog-text">Победил игрок {ending.winner + 1}</div>
      )}
      {ending.kind === "victory" && <div className="dialog-text">Дней в партии: {ending.days}</div>}
      <DialogButton
        label="Новая игра"
        onClick={() => {
          onNew(mapIndex);
        }}
      />
    </Dialog>
  );
}
