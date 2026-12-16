import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NoticeDialog } from "./NoticeDialog.tsx";
import { SaveSlowNotice } from "./SaveSlowNotice.tsx";
import { TEXT } from "./texts.ts";

const noop = () => {};

describe("подробности долгого сохранения", () => {
  it("показывает подробности только при разрешённом доступе, сохраняя текст статуса", () => {
    const shown = renderToStaticMarkup(
      createElement(SaveSlowNotice, { detailsEnabled: true, onDetails: noop }),
    );
    expect(shown).toContain('class="save-slow"');
    expect(shown).toContain('role="status"');
    expect(shown).toContain(TEXT.storageSlow);
    expect(shown).toContain('aria-label="Подробнее о сохранении"');
    const covered = renderToStaticMarkup(
      createElement(SaveSlowNotice, { detailsEnabled: false, onDetails: noop }),
    );
    expect(covered).toContain(TEXT.storageSlow);
    expect(covered).not.toContain("Подробнее о сохранении");
  });

  it("открытое окно сообщает о завершении ожидания, не утверждая успешную запись", () => {
    const overlay = { text: TEXT.storageSlow, offerDump: true };
    const open = renderToStaticMarkup(
      createElement(NoticeDialog, { overlay, setOverlay: noop, slowSave: true }),
    );
    expect(open).toContain('class="dialog notice-dialog"');
    expect(open).toContain(TEXT.storageSlow);
    expect(open).toContain("Сохранить дамп");
    const done = renderToStaticMarkup(
      createElement(NoticeDialog, { overlay, setOverlay: noop, slowSave: false }),
    );
    expect(done).toContain(TEXT.storageSlowDone);
    expect(done).not.toContain(TEXT.storageSlow);
    expect(done).toContain("Сохранить дамп");
    const failure = renderToStaticMarkup(
      createElement(NoticeDialog, {
        overlay: { text: TEXT.storage, offerDump: true },
        setOverlay: noop,
        slowSave: false,
      }),
    );
    expect(failure).toContain(TEXT.storage);
    expect(failure).not.toContain(TEXT.storageSlowDone);
  });
});
