import { chooseSave, verifySave } from "@homamru/data";
import type { SaveBody } from "@homamru/data";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { dumpSource, saveDump } from "../diagnostics/dump.ts";
import { createBattleSession } from "../battle/battleSession.ts";
import type { BattleSession } from "../battle/battleSession.ts";
import { startTrialBattle } from "../battle/trialBattle.ts";
import { createBattleGame, createGame, createMenuGame } from "../game/createGame.ts";
import { loadDefaults } from "../game/content.ts";
import { createFrameMeter } from "../game/frameMeter.ts";
import { createMapNavigator } from "../game/mapNavigation.ts";
import { mapIndexOf } from "../game/maps.ts";
import { endingOf } from "../game/view.ts";
import { readSaveCopies } from "../save/readSaveCopies.ts";
import { createSaver } from "../save/saver.ts";
import type { Saver } from "../save/saver.ts";
import type { SaveStorage } from "../save/saveStorage.ts";
import { begin, beginNew } from "./beginGame.ts";
import type { Playing } from "./beginGame.ts";
import { BattleHud } from "./BattleHud.tsx";
import { FrameCounter } from "./FrameCounter.tsx";
import { GameDialogs, NO_OVERLAY } from "./GameDialogs.tsx";
import { NoticeDialog } from "./NoticeDialog.tsx";
import { SaveSlowNotice } from "./SaveSlowNotice.tsx";
import type { Overlay } from "./GameDialogs.tsx";
import { Hud } from "./Hud.tsx";
import { StartupFlow } from "./StartupFlow.tsx";
import { TEXT } from "./texts.ts";
import { useUpdateSettings } from "./UpdateProvider.tsx";
import { MultiplayerStatus } from "./MultiplayerLobby.tsx";
import { MapPicker } from "./MapPicker.tsx";
import { MultiplayerDialog } from "./MultiplayerDialog.tsx";
import { useMultiplayer } from "./useMultiplayer.ts";
import { useBugReportActions } from "./BugReportProvider.tsx";

interface AppProps {
  /** Элемент страницы, в котором Phaser рисует карту. */
  readonly gameParent: HTMLElement;
  readonly storage: SaveStorage;
}

/** Что на экране. Спецификация: docs/mechanics/04-save.md, раздел «Что видит игрок». */
type Phase =
  | { readonly kind: "loading" }
  /** Сохранение есть: «Продолжить» или «Новая игра». */
  | { readonly kind: "start"; readonly save: SaveBody; readonly adapted: boolean }
  /** Сохранение не читается. */
  | { readonly kind: "problem" }
  /**
   * Хранилище отказало, и что в нём лежит — неизвестно. Не «повреждено»:
   * молча начинать новую партию нельзя, и нельзя говорить, что сохранения нет.
   */
  | { readonly kind: "unreadable"; readonly raw: readonly [string | null, string | null] }
  | Playing;

const subscribeToNothing = (): (() => void) => doNothing;
const doNothing = (): void => {};
const noSnapshot = (): null => null;

/** Держит партию, сохранение и холст Phaser. */
export function App({ gameParent, storage }: AppProps) {
  const { settingsOpen, setSettingsOpen } = useUpdateSettings();
  const bugActions = useBugReportActions();
  const openSettings = () => setSettingsOpen(true);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [overlay, setOverlay] = useState<Overlay>(NO_OVERLAY);
  const [saver, setSaver] = useState<Saver | null>(null);
  const [slowSave, setSlowSave] = useState(false);
  /**
   * Номер попытки прочитать сохранение. Читается внутри эффекта, поэтому линтер
   * видит, что зависимость настоящая: «Прочитать ещё раз» его увеличивает.
   */
  const [attempt, setAttempt] = useState(0);
  /** Проверочный бой поверх карты; партия на карте при этом не меняется. */
  const [trial, setTrial] = useState<BattleSession | null>(null);
  const [multiplayerOpen, setMultiplayerOpen] = useState(false);
  const multiplayer = useMultiplayer();
  const frameMeter = useMemo(() => createFrameMeter(), []);
  const mapNavigator = useMemo(() => createMapNavigator(), []);
  // Отложенный ответ экспорта не должен отменять более новый выбор игрока.
  const dumpAttempt = useRef(0);

  const notice = useCallback((text: string, offerDump: boolean) => {
    // Новое предупреждение важнее ответа на предыдущий запрос выгрузки.
    dumpAttempt.current += 1;
    setOverlay({ kind: "notice", text, offerDump });
  }, []);

  // Запуск: читаем обе копии сохранения.
  useEffect(() => {
    let cancelled = false;
    async function load(round: number): Promise<void> {
      // Номер попытки нужен только чтобы эффект сработал заново: «Прочитать ещё раз».
      void round;
      const { copies, readable } = await readSaveCopies(storage);
      if (cancelled) return;
      const loaded = chooseSave(copies, loadDefaults());
      const start =
        readable && loaded.kind === "ok"
          ? { seq: loaded.record.seq, slot: loaded.slot }
          : { seq: -1, slot: null };
      const nextSaver = createSaver(
        storage,
        start,
        () => {
          notice(TEXT.storage, true);
        },
        setSlowSave,
      );
      setSaver(nextSaver);
      if (!readable) {
        // Для дампа оставляем то, что удалось прочитать, но не выбираем партию наугад.
        dumpSource.save = null;
        dumpSource.rawSaves = copies;
        setPhase({ kind: "unreadable", raw: copies });
      } else if (loaded.kind === "ok") {
        dumpSource.rawSaves = [];
        const { adapted, ...save } = loaded.record;
        dumpSource.save = save;
        setPhase({ kind: "start", save, adapted });
      } else if (loaded.kind === "none") {
        setPhase(beginNew(nextSaver, 0));
      } else {
        dumpSource.save = null;
        dumpSource.rawSaves = copies;
        setPhase({ kind: "problem" });
      }
    }
    void load(attempt);
    return () => {
      cancelled = true;
    };
  }, [storage, notice, attempt]);

  const session = multiplayer.session ?? (phase.kind === "playing" ? phase.session : null);
  const played = useSyncExternalStore(
    session?.subscribe ?? subscribeToNothing,
    session?.getSnapshot ?? noSnapshot,
  );
  // На экране один бой: проверочный или бой партии.
  const battle = trial ?? played?.battle ?? null;
  const activeMapIndex = played === null ? 0 : mapIndexOf(played.state.map.id);
  const multiplayerDialog = (
    <MultiplayerDialog
      connection={multiplayer.connection}
      snapshot={multiplayer.snapshot}
      open={multiplayerOpen}
      onClose={() => setMultiplayerOpen(false)}
    />
  );
  useEffect(() => {
    if (session === null && phase.kind === "loading") return undefined;
    const game =
      session === null
        ? createMenuGame(gameParent)
        : battle === null
          ? createGame(gameParent, session, frameMeter, mapNavigator)
          : createBattleGame(gameParent, battle, frameMeter);
    return () => {
      game.destroy(true);
    };
  }, [gameParent, session, battle, frameMeter, mapNavigator, phase.kind]);

  function exportDump(): void {
    // На экране ошибки старое сообщение не должно оставаться после нового запроса.
    if ((phase.kind === "unreadable" || phase.kind === "problem") && overlay.kind === "notice") {
      setOverlay(NO_OVERLAY);
    }
    const current = ++dumpAttempt.current;
    void saveDump(null).then((failure) => {
      if (current === dumpAttempt.current && failure !== null) {
        notice(`Не удалось сохранить дамп: ${failure}`, false);
      }
    });
  }

  function openMultiplayer(): void {
    setOverlay(NO_OVERLAY);
    setMultiplayerOpen(true);
  }

  function confirmUnreadableNew(): void {
    const replacement = createSaver(
      storage,
      { seq: -1, slot: null, resetUnknown: true },
      (resetPending) => {
        notice(resetPending ? TEXT.storageReset : TEXT.storage, true);
      },
      setSlowSave,
    );
    setSaver(replacement);
    setOverlay(NO_OVERLAY);
    setPhase(beginNew(replacement, 0));
  }

  function retryUnreadable(): void {
    dumpAttempt.current += 1;
    setOverlay(NO_OVERLAY);
    setPhase({ kind: "loading" });
    setAttempt((value) => value + 1);
  }

  function newGame(mapIndex: number): void {
    if (saver !== null) {
      if (multiplayer.session !== null) multiplayer.connection.forgetRoom();
      dumpAttempt.current += 1;
      setOverlay(NO_OVERLAY);
      setPhase(beginNew(saver, mapIndex));
    }
  }

  function continueGame(save: SaveBody): void {
    if (saver === null) return;
    setPhase(begin(saver, save));
    // Отладочный режим: до первого выпуска проверка повтором идёт всегда.
    if (!verifySave(save)) {
      notice(TEXT.replay, true);
    }
  }

  const slowBanner = slowSave &&
    !(overlay.kind === "notice" && overlay.text === TEXT.storageSlow) && (
      <SaveSlowNotice
        detailsEnabled={overlay.kind === "none" && !settingsOpen}
        onDetails={() => notice(TEXT.storageSlow, true)}
      />
    );

  if (phase.kind === "loading" && multiplayer.session === null) {
    return null;
  }

  if (
    multiplayer.session === null &&
    (phase.kind === "start" || phase.kind === "problem" || phase.kind === "unreadable")
  ) {
    const kind = phase.kind;
    const save = kind === "start" ? phase.save : null;
    return (
      <StartupFlow
        kind={kind}
        adapted={kind === "start" ? phase.adapted : false}
        confirming={overlay.kind === "confirmNew"}
        note={overlay.kind === "notice" ? overlay.text : null}
        content={multiplayerDialog}
        onContinue={() => {
          if (save !== null) continueGame(save);
        }}
        onAskNew={() => {
          if (kind === "unreadable") dumpAttempt.current += 1;
          setOverlay({ kind: "confirmNew", mapIndex: 0 });
        }}
        onNew={() => newGame(0)}
        onConfirmNew={confirmUnreadableNew}
        onCancel={() => setOverlay(NO_OVERLAY)}
        onDump={exportDump}
        onRetry={retryUnreadable}
        onUpdates={() => setSettingsOpen(true)}
        onMultiplayer={openMultiplayer}
        {...bugActions}
      />
    );
  }

  const activeSession = session;
  if (activeSession === null) return null;

  if (battle !== null) {
    return (
      <>
        <div className="hud-debug">
          <FrameCounter frameMeter={frameMeter} />
        </div>
        <BattleHud
          battle={battle}
          onSettings={() => setSettingsOpen(true)}
          inGame={trial === null}
          summary={trial === null ? played?.summary : null}
          onClose={() => {
            if (trial !== null) {
              setTrial(null);
            } else {
              // Если партия на этом кончилась, окно «Победа» или «Поражение» покажет карта.
              activeSession.leaveBattle();
            }
          }}
        />
        {overlay.kind === "notice" && (
          <NoticeDialog overlay={overlay} setOverlay={setOverlay} slowSave={slowSave} />
        )}
        <MultiplayerStatus snapshot={multiplayer.snapshot} session={multiplayer.session} />
        {multiplayerDialog}
        {slowBanner}
      </>
    );
  }

  return (
    <>
      <Hud session={activeSession} navigation={mapNavigator} onSettings={openSettings} />
      {slowBanner}
      <button
        type="button"
        className="hud hud-menu"
        onClick={() => {
          setOverlay({ kind: "menu" });
        }}
      >
        Меню
      </button>
      <div className="hud-debug">
        <FrameCounter frameMeter={frameMeter} />
        <MapPicker
          activeMapIndex={activeMapIndex}
          onSelect={(mapIndex) => {
            // Список остаётся на текущей карте, пока игрок не подтвердил новую игру.
            setOverlay({ kind: "confirmNew", mapIndex });
          }}
        />
      </div>
      <GameDialogs
        overlay={overlay}
        slowSave={slowSave}
        ending={played === null ? null : endingOf(played.state)}
        mapIndex={activeMapIndex}
        setOverlay={setOverlay}
        onNew={newGame}
        onTrial={(kind) => {
          setOverlay(NO_OVERLAY);
          // Каждый бой — с новым сидом; сам бой от сида зависит полностью.
          const trialBattle = startTrialBattle(Date.now() % 2_000_000_000, kind);
          setTrial(createBattleSession(trialBattle.state, undefined, 0, trialBattle.opening));
        }}
        onDump={exportDump}
        onUpdates={() => setSettingsOpen(true)}
        onMultiplayer={() => setMultiplayerOpen(true)}
        {...bugActions}
      />
      <MultiplayerStatus snapshot={multiplayer.snapshot} session={multiplayer.session} />
      {multiplayerDialog}
    </>
  );
}
