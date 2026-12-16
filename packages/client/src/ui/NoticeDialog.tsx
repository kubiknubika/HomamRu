import { useEffect, useRef, useState } from "react";
import { saveDump } from "../diagnostics/dump.ts";
import { Dialog, DialogButton } from "./Dialog.tsx";
import { TEXT } from "./texts.ts";

/** Предупреждение на карте и в бою; выгрузка не заменяет само предупреждение. */
export function NoticeDialog({
  overlay,
  setOverlay,
  slowSave,
}: {
  readonly overlay: { readonly text: string; readonly offerDump: boolean };
  readonly setOverlay: (overlay: { readonly kind: "none" }) => void;
  readonly slowSave: boolean;
}) {
  const [outcome, setOutcome] = useState<{ notice: typeof overlay; failure: string } | null>(null);
  const attempt = useRef(0);
  useEffect(
    () => () => {
      attempt.current += 1;
    },
    [],
  );
  const failure = outcome?.notice === overlay ? outcome.failure : null;

  function exportDump(): void {
    const current = ++attempt.current;
    setOutcome(null);
    void saveDump(null).then((result) => {
      if (current === attempt.current && result !== null)
        setOutcome({ notice: overlay, failure: result });
    });
  }

  return (
    <Dialog title="Внимание" className="notice-dialog">
      <div className="dialog-text">
        {overlay.text === TEXT.storageSlow && !slowSave ? TEXT.storageSlowDone : overlay.text}
      </div>
      {overlay.offerDump && <DialogButton label="Сохранить дамп" onClick={exportDump} />}
      {failure !== null && (
        <div className="dialog-text" role="status">
          Не удалось сохранить дамп: {failure}
        </div>
      )}
      <DialogButton label="Закрыть" onClick={() => setOverlay({ kind: "none" })} />
    </Dialog>
  );
}
