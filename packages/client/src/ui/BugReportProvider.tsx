import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { DumpError } from "@homamru/data";
import { OPEN_BUG_REPORT_EVENT } from "../diagnostics/events.ts";
import { BugReportForm } from "./BugReportForm.tsx";
import { BugTrackerDialog } from "./BugTrackerDialog.tsx";

export type BugReportView = "report" | "tracker" | null;

interface BugReportActions {
  readonly onBugReport: () => void;
  readonly onBugTracker: () => void;
}

const noop = (): void => {};
const Context = createContext<BugReportActions>({
  onBugReport: noop,
  onBugTracker: noop,
});

function dumpErrorOf(value: unknown): DumpError | null {
  if (typeof value !== "object" || value === null) return null;
  const error = value as Record<string, unknown>;
  if (typeof error.message !== "string") return null;
  return { message: error.message, stack: typeof error.stack === "string" ? error.stack : null };
}

/** One global in-game report center, available over the map, battle and startup screens. */
export function BugReportProvider({ children }: { readonly children: ReactNode }) {
  const [view, setView] = useState<BugReportView>(null);
  const [crashError, setCrashError] = useState<DumpError | null>(null);
  useEffect(() => {
    const openReport = (event: Event): void => {
      setCrashError(dumpErrorOf((event as CustomEvent<unknown>).detail));
      setView("report");
    };
    window.addEventListener(OPEN_BUG_REPORT_EVENT, openReport);
    return () => window.removeEventListener(OPEN_BUG_REPORT_EVENT, openReport);
  }, []);
  const actions: BugReportActions = {
    onBugReport: () => {
      setCrashError(null);
      setView("report");
    },
    onBugTracker: () => {
      setCrashError(null);
      setView("tracker");
    },
  };
  function close(): void {
    setView(null);
    setCrashError(null);
  }
  function openTracker(): void {
    setCrashError(null);
    setView("tracker");
  }
  function newReport(): void {
    setCrashError(null);
    setView("report");
  }
  return (
    <Context.Provider value={actions}>
      {children}
      {view === "report" && (
        <BugReportForm crashError={crashError} onClose={close} onOpenTracker={openTracker} />
      )}
      {view === "tracker" && <BugTrackerDialog onClose={close} onNewReport={newReport} />}
    </Context.Provider>
  );
}

/** Safe no-op default keeps isolated UI stories and static-render tests usable. */
export function useBugReportActions(): BugReportActions {
  return useContext(Context);
}
