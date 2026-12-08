import { Capacitor } from "@capacitor/core";
import { useEffect, useState, useSyncExternalStore } from "react";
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
  const [message, setMessage] = useState<string | null>(null);
  const [manualCheck, setManualCheck] = useState(0);
  const style = useSyncExternalStore<ResourceStyle>(
    subscribeResourceStyle,
    getResourceStyle,
    () => "classic",
  );
  const [styleError, setStyleError] = useState(false);
  const isAndroid = Capacitor.getPlatform() === "android";

  useEffect(() => {
    let cancelled = false;
    void checkUpdate(channel)
      .then((build) => {
        if (!cancelled) {
          setAvailable(build === null ? null : { channel, build });
          if (manualCheck > 0)
            setMessage(build === null ? "Новых обновлений пока нет." : "Найдено обновление.");
        }
      })
      .catch(() => {
        if (!cancelled && manualCheck > 0)
          setMessage("Не удалось проверить обновления. Проверьте интернет и попробуйте ещё раз.");
      });
    return () => {
      cancelled = true;
    };
  }, [channel, manualCheck]);

  async function install(update: NonNullable<Result>): Promise<void> {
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
    <Dialog title="Доступно обновление">
      <div className="dialog-text">
        Новая сборка: {available.build}. Android попросит подтвердить установку.
      </div>
      {available.channel === "preview" && (
        <div className="dialog-text">
          Это может быть пробная версия с ошибками или без других недавних изменений.
        </div>
      )}
      {message !== null && <div className="dialog-text">{message}</div>}
      {busy ? (
        <div className="dialog-text">Скачивание обновления…</div>
      ) : (
        <>
          <DialogButton label="Обновить" onClick={() => void install(available)} />
          <DialogButton
            label="Проверить снова"
            onClick={() => {
              setMessage(null);
              setManualCheck((n) => n + 1);
            }}
          />
          <DialogButton
            label="Позже"
            onClick={() => {
              setAvailable(null);
              setMessage(null);
            }}
          />
        </>
      )}
    </Dialog>
  );
}
