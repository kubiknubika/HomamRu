import { Capacitor } from "@capacitor/core";
import type { DumpError } from "@homamru/data";
import { useState } from "react";
import type { FormEvent, KeyboardEventHandler } from "react";
import { createCurrentDump } from "../diagnostics/dump.ts";
import { GAME_VERSION } from "../diagnostics/version.ts";
import {
  BUG_TRACKER_CONFIG,
  BUG_TRACKER_LIMITS,
  submitBugReport,
  ticketCode,
} from "../bugReports/bugTracker.ts";
import type { BugReportCategory, SubmittedBugReport } from "../bugReports/bugTracker.ts";
import { Dialog, DialogButton } from "./Dialog.tsx";

interface BugReportFormProps {
  readonly onClose: () => void;
  readonly onOpenTracker: () => void;
  readonly crashError?: DumpError | null;
}

function dumpBytes(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

function formatBytes(bytes: number): string {
  return bytes < 1024 ? `${bytes} Б` : `${(bytes / 1024).toFixed(1)} КБ`;
}

export function BugReportForm({ onClose, onOpenTracker, crashError = null }: BugReportFormProps) {
  const [category, setCategory] = useState<BugReportCategory>("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [stepsToReproduce, setStepsToReproduce] = useState("");
  const [expectedBehavior, setExpectedBehavior] = useState("");
  const [actualBehavior, setActualBehavior] = useState(
    () => crashError?.message.slice(0, 2000) ?? "",
  );
  const [diagnosticDump, setDiagnosticDump] = useState<string | null>(null);
  const [dumpError, setDumpError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedBugReport | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);

  const onKeyDown: KeyboardEventHandler<HTMLDivElement> = (event) => {
    if (event.key === "Escape" && !sending) {
      event.preventDefault();
      onClose();
    }
  };

  function changeDump(checked: boolean): void {
    setDumpError(null);
    if (!checked) {
      setDiagnosticDump(null);
      return;
    }
    try {
      const dump = createCurrentDump(crashError);
      const bytes = dumpBytes(dump);
      if (bytes > BUG_TRACKER_LIMITS.maxDiagnosticDumpBytes) {
        setDiagnosticDump(null);
        setDumpError("Дамп больше 700 КБ и не может быть приложен к обращению.");
        return;
      }
      setDiagnosticDump(dump);
    } catch {
      setDiagnosticDump(null);
      setDumpError("Не удалось подготовить диагностический дамп.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (sending) return;
    setError(null);
    setSending(true);
    try {
      const result = await submitBugReport(
        {
          category,
          title,
          description,
          stepsToReproduce,
          expectedBehavior,
          actualBehavior,
          gameVersion: GAME_VERSION,
          platform: Capacitor.getPlatform(),
        },
        diagnosticDump,
      );
      setSubmitted(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось отправить обращение.");
    } finally {
      setSending(false);
    }
  }

  async function copyCode(): Promise<void> {
    if (submitted === null) return;
    try {
      await navigator.clipboard.writeText(ticketCode(submitted.ticket));
      setCopyMessage("Код скопирован.");
    } catch {
      setCopyMessage("Не удалось скопировать. Выделите код и скопируйте его вручную.");
    }
  }

  if (submitted !== null) {
    return (
      <Dialog
        title="Обращение отправлено"
        className="bug-report-dialog"
        backdropClassName="bug-report-backdrop"
        modal
        onKeyDown={onKeyDown}
      >
        <div className="dialog-text" role="status">
          Обращение сохранено в общем багтрекере. Номер:{" "}
          {submitted.ticket.id.slice(0, 8).toUpperCase()}.
        </div>
        <div className="dialog-text">
          Код восстановления даёт доступ к этому обращению. Он сохранён только на этом устройстве;
          не публикуйте его и сохраните копию, если хотите открыть обращение на другом устройстве.
        </div>
        <code className="bug-ticket-code">{ticketCode(submitted.ticket)}</code>
        <DialogButton label="Скопировать код восстановления" onClick={() => void copyCode()} />
        {copyMessage !== null && (
          <div className="dialog-text" role="status">
            {copyMessage}
          </div>
        )}
        {!submitted.storedLocally && (
          <div className="dialog-text" role="alert">
            Не удалось сохранить код на устройстве. Скопируйте его сейчас: без кода восстановить
            доступ нельзя.
          </div>
        )}
        <DialogButton label="Мои обращения" onClick={onOpenTracker} />
        <DialogButton label="Готово" onClick={onClose} />
      </Dialog>
    );
  }

  return (
    <Dialog
      title="Сообщить о проблеме"
      className="bug-report-dialog"
      backdropClassName="bug-report-backdrop"
      modal
      onKeyDown={onKeyDown}
    >
      <div className="dialog-text">
        Опишите, что произошло и как это повторить. В обращение автоматически попадут только версия
        игры и тип платформы.
      </div>
      {BUG_TRACKER_CONFIG === null && (
        <div className="dialog-text" role="alert">
          Общий багтрекер не настроен в этой сборке.
        </div>
      )}
      <form className="bug-report-form" onSubmit={(event) => void submit(event)}>
        <label className="bug-field">
          <span>Тип обращения</span>
          <select
            className="bug-control"
            value={category}
            onChange={(event) => setCategory(event.currentTarget.value as BugReportCategory)}
          >
            <option value="bug">Ошибка в игре</option>
            <option value="suggestion">Предложение</option>
            <option value="other">Другое</option>
          </select>
        </label>
        <label className="bug-field">
          <span>Краткий заголовок</span>
          <input
            className="bug-control"
            autoFocus
            required
            minLength={5}
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
            placeholder="Например: герой застрял у города"
          />
        </label>
        <label className="bug-field">
          <span>Что произошло?</span>
          <textarea
            className="bug-control"
            required
            minLength={15}
            maxLength={5000}
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.currentTarget.value)}
            placeholder="Опишите результат и обстоятельства."
          />
        </label>
        <label className="bug-field">
          <span>Шаги для повторения (необязательно)</span>
          <textarea
            className="bug-control"
            maxLength={5000}
            rows={3}
            value={stepsToReproduce}
            onChange={(event) => setStepsToReproduce(event.currentTarget.value)}
            placeholder="1. Откройте карту… 2. Выберите героя…"
          />
        </label>
        <label className="bug-field">
          <span>Какого результата ожидали? (необязательно)</span>
          <textarea
            className="bug-control"
            maxLength={2000}
            rows={2}
            value={expectedBehavior}
            onChange={(event) => setExpectedBehavior(event.currentTarget.value)}
          />
        </label>
        <label className="bug-field">
          <span>Что получилось фактически? (необязательно)</span>
          <textarea
            className="bug-control"
            maxLength={2000}
            rows={2}
            value={actualBehavior}
            onChange={(event) => setActualBehavior(event.currentTarget.value)}
          />
        </label>
        {crashError !== null && (
          <div className="dialog-text" role="status">
            Сообщение ошибки из предыдущего окна подставлено в фактический результат; проверьте его
            перед отправкой. Стек вызовов попадёт только в дамп, если вы отдельно приложите его.
          </div>
        )}
        <section className="bug-dump-choice" aria-label="Диагностические данные">
          <label className="bug-checkbox">
            <input
              type="checkbox"
              checked={diagnosticDump !== null}
              onChange={(event) => changeDump(event.currentTarget.checked)}
            />
            <span>Приложить полный диагностический дамп</span>
          </label>
          <div className="dialog-text">
            По умолчанию дамп не отправляется. Он может содержать состояние и историю партии,
            сохранённые данные и сведения об устройстве. Если отметить пункт, сначала просмотрите
            содержимое ниже; отправка произойдёт только после нажатия кнопки.
          </div>
          {diagnosticDump !== null && (
            <details className="bug-dump-preview">
              <summary>Просмотреть дамп ({formatBytes(dumpBytes(diagnosticDump))})</summary>
              <pre>{diagnosticDump}</pre>
            </details>
          )}
          {dumpError !== null && (
            <div className="dialog-text" role="alert">
              {dumpError}
            </div>
          )}
        </section>
        <div className="bug-report-privacy">
          Email и имя не запрашиваются. Не указывайте пароли и личные данные. Отчёт отправится в
          Supabase только после нажатия кнопки «Отправить обращение». Ключ для просмотра статуса
          останется на устройстве.
        </div>
        {error !== null && (
          <div className="dialog-text" role="alert">
            {error}
          </div>
        )}
        {sending && (
          <div className="dialog-text" role="status">
            Отправляем обращение…
          </div>
        )}
        <button
          type="submit"
          className="dialog-button"
          disabled={sending || BUG_TRACKER_CONFIG === null}
        >
          Отправить обращение
        </button>
        <DialogButton label="Мои обращения" onClick={onOpenTracker} />
        <DialogButton label="Отмена" onClick={onClose} />
      </form>
    </Dialog>
  );
}
