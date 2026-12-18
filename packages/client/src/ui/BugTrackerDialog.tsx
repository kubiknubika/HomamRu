import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEventHandler } from "react";
import {
  BUG_TRACKER_CONFIG,
  fetchBugReport,
  parseTicketCode,
  readTicketRefs,
  removeTicketRef,
  storeTicketRef,
  ticketCode,
} from "../bugReports/bugTracker.ts";
import type { BugReportRecord, BugTicketRef } from "../bugReports/bugTracker.ts";
import { Dialog, DialogButton } from "./Dialog.tsx";

interface BugTrackerDialogProps {
  readonly onClose: () => void;
  readonly onNewReport: () => void;
}

interface TicketEntry {
  readonly ticket: BugTicketRef;
  readonly report: BugReportRecord | null;
}

const STATUS_LABEL: Record<BugReportRecord["status"], string> = {
  new: "Новая",
  triaged: "Рассматривается",
  in_progress: "В работе",
  resolved: "Исправлена",
  declined: "Не планируется",
};

const CATEGORY_LABEL: Record<BugReportRecord["category"], string> = {
  bug: "Ошибка",
  suggestion: "Предложение",
  other: "Другое",
};

function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("ru-RU");
}

export function BugTrackerDialog({ onClose, onNewReport }: BugTrackerDialogProps) {
  const [initialTickets] = useState(() => readTicketRefs());
  const [tickets, setTickets] = useState<BugTicketRef[]>(initialTickets);
  const [entries, setEntries] = useState<TicketEntry[]>([]);
  const [loaded, setLoaded] = useState(initialTickets.length === 0);
  const [adding, setAdding] = useState(false);
  const loadingRef = useRef(false);
  const loading = tickets.length > 0 && !loaded;
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

  const onKeyDown: KeyboardEventHandler<HTMLDivElement> = (event) => {
    if (event.key === "Escape" && !loading && !adding) {
      event.preventDefault();
      onClose();
    }
  };

  const refresh = useCallback(async (): Promise<void> => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const current = readTicketRefs();
    setTickets(current);
    setLoaded(current.length === 0);
    setError(null);
    try {
      const loadedEntries = await Promise.all(
        current.map(async (ticket) => ({ ticket, report: await fetchBugReport(ticket) })),
      );
      setEntries(loadedEntries);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось обновить список обращений.");
    } finally {
      loadingRef.current = false;
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (initialTickets.length === 0) return undefined;
    let cancelled = false;
    loadingRef.current = true;
    void Promise.all(
      initialTickets.map(async (ticket) => ({ ticket, report: await fetchBugReport(ticket) })),
    )
      .then((loadedEntries) => {
        if (!cancelled) setEntries(loadedEntries);
      })
      .catch((reason: unknown) => {
        if (!cancelled)
          setError(
            reason instanceof Error ? reason.message : "Не удалось обновить список обращений.",
          );
      })
      .finally(() => {
        if (!cancelled) {
          loadingRef.current = false;
          setLoaded(true);
        }
      });
    return () => {
      cancelled = true;
      loadingRef.current = false;
    };
  }, [initialTickets]);

  async function addTicket(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (adding) return;
    const ticket = parseTicketCode(code);
    if (ticket === null) {
      setError("Код не распознан. Нужны UUID обращения, точка и ключ восстановления.");
      return;
    }
    setAdding(true);
    setError(null);
    try {
      const report = await fetchBugReport(ticket);
      if (report === null) {
        setError("Обращение не найдено. Проверьте номер и секретный ключ восстановления.");
        return;
      }
      const storedLocally = storeTicketRef(ticket);
      if (!storedLocally) {
        setError("Не удалось сохранить код на устройстве. Сохраните код восстановления отдельно.");
        setRecoveryCode(ticketCode(ticket));
      }
      const next = [ticket, ...tickets.filter((saved) => saved.id !== ticket.id)];
      setTickets(next);
      setEntries((existing) => [
        { ticket, report },
        ...existing.filter((entry) => entry.ticket.id !== ticket.id),
      ]);
      setCode("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось добавить обращение.");
    } finally {
      setAdding(false);
    }
  }

  function hideTicket(id: string): void {
    removeTicketRef(id);
    setTickets((current) => current.filter((ticket) => ticket.id !== id));
    setEntries((current) => current.filter((entry) => entry.ticket.id !== id));
  }

  async function copyCode(ticket: BugTicketRef): Promise<void> {
    const value = ticketCode(ticket);
    try {
      await navigator.clipboard.writeText(value);
      setRecoveryCode(null);
      setCopyMessage("Код восстановления скопирован.");
    } catch {
      setRecoveryCode(value);
      setCopyMessage(
        "Не удалось скопировать автоматически. Код можно выделить и скопировать вручную.",
      );
    }
  }

  return (
    <Dialog
      title="Мои обращения"
      className="bug-tracker-dialog"
      backdropClassName="bug-report-backdrop"
      modal
      onKeyDown={onKeyDown}
    >
      <div className="dialog-text">
        Здесь показаны обращения, сохранённые на этом устройстве. Статус и ответ обновляются из
        общего трекера.
      </div>
      {BUG_TRACKER_CONFIG === null && (
        <div className="dialog-text" role="alert">
          Общий багтрекер не настроен в этой сборке.
        </div>
      )}
      {error !== null && (
        <div className="dialog-text" role="alert">
          {error}
        </div>
      )}
      {copyMessage !== null && (
        <div className="dialog-text" role="status">
          {copyMessage}
        </div>
      )}
      {recoveryCode !== null && <code className="bug-ticket-code">{recoveryCode}</code>}
      {loading && (
        <div className="dialog-text" role="status">
          Обновляем список…
        </div>
      )}
      {!loading && tickets.length === 0 && (
        <div className="dialog-text">Пока нет сохранённых обращений.</div>
      )}
      <div className="bug-ticket-list">
        {entries.map(({ ticket, report }) => (
          <article key={ticket.id} className="bug-ticket-card">
            {report === null ? (
              <>
                <div className="bug-ticket-heading">Обращение недоступно</div>
                <div className="dialog-text">
                  Возможно, оно удалено или ключ не подходит. Код:{" "}
                  {ticket.id.slice(0, 8).toUpperCase()}.
                </div>
              </>
            ) : (
              <>
                <div className="bug-ticket-heading">
                  <span>{report.title}</span>
                  <span className={`bug-ticket-status bug-ticket-status-${report.status}`}>
                    {STATUS_LABEL[report.status]}
                  </span>
                </div>
                <div className="bug-ticket-meta">
                  {CATEGORY_LABEL[report.category]} · {dateLabel(report.created_at)} ·{" "}
                  {report.game_version}
                </div>
                <div className="dialog-text bug-ticket-description">{report.description}</div>
                {report.steps_to_reproduce !== null && report.steps_to_reproduce !== "" && (
                  <details className="bug-ticket-details">
                    <summary>Шаги воспроизведения</summary>
                    <div className="dialog-text">{report.steps_to_reproduce}</div>
                  </details>
                )}
                {(report.expected_behavior !== null || report.actual_behavior !== null) && (
                  <details className="bug-ticket-details">
                    <summary>Ожидалось и получилось</summary>
                    {report.expected_behavior !== null && (
                      <div className="dialog-text">Ожидалось: {report.expected_behavior}</div>
                    )}
                    {report.actual_behavior !== null && (
                      <div className="dialog-text">Получилось: {report.actual_behavior}</div>
                    )}
                  </details>
                )}
                {report.admin_reply !== null && report.admin_reply !== "" && (
                  <div className="bug-admin-reply">
                    <strong>Ответ команды:</strong> {report.admin_reply}
                  </div>
                )}
                <button
                  type="button"
                  className="bug-inline-button"
                  onClick={() => void copyCode(ticket)}
                >
                  Скопировать код восстановления
                </button>
              </>
            )}
            <button
              type="button"
              className="bug-inline-button"
              onClick={() => hideTicket(ticket.id)}
            >
              Убрать из списка на этом устройстве
            </button>
          </article>
        ))}
      </div>
      <details className="bug-restore-ticket">
        <summary>Добавить обращение по коду восстановления</summary>
        <form className="bug-restore-form" onSubmit={(event) => void addTicket(event)}>
          <label className="bug-field">
            <span>Код из письма или с другого устройства</span>
            <input
              className="bug-control"
              value={code}
              onChange={(event) => setCode(event.currentTarget.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder="UUID.ключ"
            />
          </label>
          <button type="submit" className="dialog-button" disabled={adding || loading}>
            {adding ? "Проверяем код…" : "Добавить обращение"}
          </button>
        </form>
      </details>
      <div className="bug-tracker-actions">
        <DialogButton label="Новое обращение" onClick={onNewReport} />
        <DialogButton label="Обновить список" onClick={() => void refresh()} />
        <DialogButton label="Закрыть" onClick={onClose} />
      </div>
    </Dialog>
  );
}
