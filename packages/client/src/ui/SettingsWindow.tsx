import { useRef } from "react";
import type { KeyboardEvent } from "react";
import { RESOURCES } from "@homamru/core";
import { RESOURCE_STYLES } from "../game/resourceStyle.ts";
import type { ResourceStyle } from "../game/resourceStyle.ts";
import type { UpdateChannel } from "../update/update.ts";
import { AudioSettings } from "./AudioSettings.tsx";
import { Dialog, DialogButton } from "./Dialog.tsx";
import { HudIcon } from "./HudArt.tsx";
import { ResourceIcon } from "./Resources.tsx";
import { useBugReportActions } from "./BugReportProvider.tsx";

interface SettingsWindowProps {
  readonly channel: UpdateChannel;
  readonly style: ResourceStyle;
  readonly styleError: boolean;
  readonly storageError: boolean;
  readonly message: string | null;
  readonly isAndroid: boolean;
  readonly onChannel: (channel: UpdateChannel) => void;
  readonly onStyle: (style: ResourceStyle) => void;
  readonly onCheck: () => void;
  readonly onDone: () => void;
}

/** Переходы ничего не скрывают; содержимое и предупреждения остаются в общем списке. */
export function SettingsWindow(props: SettingsWindowProps) {
  const { onBugReport, onBugTracker } = useBugReportActions();
  const dialog = useRef<HTMLDivElement>(null);
  const navigate = (id: string): void => {
    dialog.current?.querySelector(`#${id}`)?.scrollIntoView({ block: "start" });
  };
  const keyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      props.onDone();
    } else if (event.key === "Tab") {
      // Из радиогруппы в последовательности Tab участвует только выбранный вариант.
      const controls = [
        ...(dialog.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled):not([type="radio"]), input[type="radio"]:checked:not(:disabled)',
        ) ?? []),
      ];
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  };
  return (
    <Dialog
      title="Настройки игры"
      className="settings-dialog"
      ref={dialog}
      modal
      onKeyDown={keyDown}
    >
      <div className="settings-toolbar">
        <button type="button" className="circle-nav-button" autoFocus onClick={props.onDone}>
          Готово
        </button>
        <nav className="settings-nav" aria-label="Разделы настроек">
          {(
            [
              ["settings-sound", "Звук"],
              ["settings-resources", "Ресурсы"],
              ["settings-updates", "Обновления"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="circle-nav-button"
              onClick={() => navigate(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
      <AudioSettings />
      <section className="settings-section" aria-labelledby="settings-resources">
        <h2 id="settings-resources">
          <ResourceIcon key={props.style} resource="gold" style={props.style} />
          <span>Значки ресурсов</span>
        </h2>
        <div className="dialog-text">Для строки ресурсов и кучек на карте:</div>
        {RESOURCE_STYLES.map((option) => (
          <label key={option.id} className="update-choice resource-style-choice">
            <input
              type="radio"
              name="resource-style"
              checked={props.style === option.id}
              onChange={() => props.onStyle(option.id)}
            />
            <span>
              {option.label}
              <span className="resource-style-preview">
                {RESOURCES.map((resource) => (
                  <ResourceIcon
                    key={`${option.id}-${resource}`}
                    resource={resource}
                    style={option.id}
                  />
                ))}
              </span>
            </span>
          </label>
        ))}
        <div className="dialog-text">
          В неполных наборах недостающие изображения заменены нашими значками.
        </div>
        {props.styleError && (
          <div className="dialog-text" role="alert">
            Не удалось сохранить выбор значков. Попробуйте ещё раз.
          </div>
        )}
      </section>
      <section className="settings-section" aria-labelledby="settings-updates">
        <h2 id="settings-updates">
          <HudIcon id="setting-updates" />
          <span>Обновления игры</span>
        </h2>
        <div className="dialog-text">Выберите канал на этом телефоне:</div>
        <label className="update-choice">
          <input
            type="radio"
            name="update-channel"
            checked={props.channel === "stable"}
            onChange={() => props.onChannel("stable")}
          />
          <span>
            <strong>Обычные</strong> — основные версии игры.
          </span>
        </label>
        <label className="update-choice">
          <input
            type="radio"
            name="update-channel"
            checked={props.channel === "preview"}
            onChange={() => props.onChannel("preview")}
          />
          <span>
            <strong>Все новые, включая пробные</strong> — приходят раньше, но могут работать
            нестабильно, не содержать другие недавние изменения или повредить сохранение.
          </span>
        </label>
        <div className="dialog-text">
          После пробной версии возврат к обычной возможен только когда выйдет более новая обычная
          версия.
        </div>
        {props.storageError && (
          <div className="dialog-text" role="alert">
            Не удалось сохранить выбор. Попробуйте ещё раз.
          </div>
        )}
        {props.message !== null && (
          <div className="dialog-text" role="status">
            {props.message}
          </div>
        )}
        {props.isAndroid && <DialogButton label="Проверить сейчас" onClick={props.onCheck} />}
      </section>
      <section className="settings-section" aria-labelledby="settings-bug-tracker">
        <h2 id="settings-bug-tracker">Обратная связь</h2>
        <div className="dialog-text">
          Опишите ошибку в игре или проверьте статус уже отправленного обращения.
        </div>
        <DialogButton label="Сообщить об ошибке" onClick={onBugReport} />
        <DialogButton label="Мои обращения" onClick={onBugTracker} />
      </section>
    </Dialog>
  );
}
