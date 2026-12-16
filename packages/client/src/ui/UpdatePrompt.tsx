import { Capacitor } from "@capacitor/core";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  getResourceStyle,
  setResourceStyle,
  subscribeResourceStyle,
} from "../game/resourceStyle.ts";
import type { ResourceStyle } from "../game/resourceStyle.ts";
import { checkUpdate, installUpdate } from "../update/update.ts";
import type { UpdateChannel } from "../update/update.ts";
import { Dialog, DialogButton } from "./Dialog.tsx";
import { useUpdateSettings } from "./UpdateProvider.tsx";
import { SettingsWindow } from "./SettingsWindow.tsx";

type Result = { channel: UpdateChannel; build: string } | null;

/** Проверка не мешает запуску игры; установка всегда требует согласия игрока. */
export function UpdatePrompt() {
  const { channel, settingsOpen, setSettingsOpen, setChannel, storageError } = useUpdateSettings();
  const [available, setAvailable] = useState<Result>(null);
  const [busy, setBusy] = useState(false);
  const installing = useRef(false);
  const [settled, setSettled] = useState<{
    channel: UpdateChannel;
    round: number;
    ok: boolean;
  } | null>(null);
  const checkAttempt = useRef(0);
  const [message, setMessage] = useState<string | null>(null);
  const [manualCheck, setManualCheck] = useState(0);
  const style = useSyncExternalStore<ResourceStyle>(
    subscribeResourceStyle,
    getResourceStyle,
    () => "classic",
  );
  const [styleError, setStyleError] = useState(false);
  const isAndroid = Capacitor.getPlatform() === "android";
  const checking = settled === null || settled.channel !== channel || settled.round !== manualCheck;
  const verified = !checking && settled.ok;

  useEffect(() => {
    const current = ++checkAttempt.current;
    void checkUpdate(channel)
      .then((build) => {
        if (current === checkAttempt.current) {
          setSettled({ channel, round: manualCheck, ok: true });
          setAvailable(build === null ? null : { channel, build });
          if (manualCheck > 0)
            setMessage(build === null ? "Новых обновлений пока нет." : "Найдено обновление.");
        }
      })
      .catch(() => {
        if (current === checkAttempt.current) {
          setSettled({ channel, round: manualCheck, ok: false });
          if (manualCheck > 0)
            setMessage("Не удалось проверить обновления. Проверьте интернет и попробуйте ещё раз.");
        }
      });
    return () => {
      if (current === checkAttempt.current) checkAttempt.current += 1;
    };
  }, [channel, manualCheck]);

  async function install(update: NonNullable<Result>): Promise<void> {
    if (installing.current) return;
    installing.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const permissionRequired = await installUpdate(update.channel, update.build);
      setMessage(
        permissionRequired
          ? "Разрешите установку из этого источника в настройках, вернитесь в игру и нажмите «Обновить» снова."
          : "Подтвердите установку в окне Android. Если вы закрыли его, попробуйте ещё раз.",
      );
    } catch {
      setMessage(
        "Не удалось скачать обновление. Возможно, появилась другая версия. Проверьте интернет и попробуйте проверить обновления снова.",
      );
    } finally {
      installing.current = false;
      setBusy(false);
    }
  }

  if (settingsOpen) {
    return (
      <SettingsWindow
        channel={channel}
        style={style}
        styleError={styleError}
        storageError={storageError}
        message={message}
        isAndroid={isAndroid}
        onChannel={setChannel}
        onStyle={(value) => setStyleError(!setResourceStyle(value))}
        onCheck={() => {
          checkAttempt.current += 1;
          setMessage("Проверяем обновления…");
          setManualCheck((n) => n + 1);
        }}
        onDone={() => {
          setSettingsOpen(false);
          setMessage(null);
        }}
      />
    );
  }

  if (available === null || available.channel !== channel) return null;
  return (
    <Dialog title="Доступно обновление" className="update-dialog">
      <div className="dialog-text">
        Новая сборка: {available.build}. Android попросит подтвердить установку.
      </div>
      {available.channel === "preview" && (
        <div className="dialog-text update-preview-note">
          Это может быть пробная версия с ошибками или без других недавних изменений.
        </div>
      )}
      {checking ? (
        <div className="dialog-text" role="status">
          Проверяем обновления…
        </div>
      ) : (
        message !== null && (
          <div className="dialog-text" role="status">
            {message}
          </div>
        )
      )}
      {busy ? (
        <div className="dialog-text update-progress">Скачивание обновления…</div>
      ) : (
        <>
          {!checking && verified && (
            <DialogButton label="Обновить" onClick={() => void install(available)} />
          )}
          {!checking && (
            <DialogButton
              label="Проверить снова"
              onClick={() => {
                checkAttempt.current += 1;
                setMessage(null);
                setManualCheck((n) => n + 1);
              }}
            />
          )}
          <DialogButton
            label="Позже"
            onClick={() => {
              checkAttempt.current += 1;
              setAvailable(null);
              setMessage(null);
            }}
          />
        </>
      )}
    </Dialog>
  );
}
