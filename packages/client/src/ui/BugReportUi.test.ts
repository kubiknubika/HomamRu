import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BugReportForm } from "./BugReportForm.tsx";
import { BugTrackerDialog } from "./BugTrackerDialog.tsx";
import { GameDialogs, NO_OVERLAY } from "./GameDialogs.tsx";
import { SettingsWindow } from "./SettingsWindow.tsx";
import { StartScreen } from "./StartScreens.tsx";

const noop = (): void => {};

function menu(): string {
  return renderToStaticMarkup(
    createElement(GameDialogs, {
      overlay: { kind: "menu" },
      ending: null,
      slowSave: false,
      mapIndex: 0,
      setOverlay: noop,
      onNew: noop,
      onTrial: noop,
      onDump: noop,
      onUpdates: noop,
      onMultiplayer: noop,
      onBugReport: noop,
      onBugTracker: noop,
    }),
  );
}

describe("in-game bug reporter entry points", () => {
  it("offers reporting and the personal tracker in the game menu", () => {
    const html = menu();
    expect(html).toContain("Сообщить об ошибке");
    expect(html).toContain("Мои обращения");
    expect(html).toContain("Сохранить дамп");
  });

  it("makes the reporter available before continuing a saved game", () => {
    const html = renderToStaticMarkup(
      createElement(StartScreen, {
        adapted: false,
        confirming: false,
        onUpdates: noop,
        onMultiplayer: noop,
        onContinue: noop,
        onAskNew: noop,
        onNew: noop,
        onCancel: noop,
        onBugReport: noop,
        onBugTracker: noop,
      }),
    );
    expect(html).toContain("Сообщить об ошибке");
    expect(html).toContain("Мои обращения");
  });

  it("provides report links from settings, including when settings open over a battle", () => {
    const html = renderToStaticMarkup(
      createElement(SettingsWindow, {
        channel: "stable",
        style: "classic",
        styleError: false,
        storageError: false,
        message: null,
        isAndroid: false,
        onChannel: noop,
        onStyle: noop,
        onCheck: noop,
        onDone: noop,
      }),
    );
    expect(html).toContain("Обратная связь");
    expect(html).toContain("Сообщить об ошибке");
    expect(html).toContain("Мои обращения");
  });

  it("explains explicit dump consent and does not attach a dump by default", () => {
    const html = renderToStaticMarkup(
      createElement(BugReportForm, { onClose: noop, onOpenTracker: noop }),
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('class="backdrop bug-report-backdrop"');
    expect(html).toContain("Опишите, что произошло и как это повторить");
    expect(html).toContain("По умолчанию дамп не отправляется");
    expect(html).toContain("сначала просмотрите содержимое ниже");
    expect(html).toContain("Отправить обращение");
    expect(html).not.toContain("<pre");
  });

  it("prefills a caught error for review but keeps its stack inside the optional dump", () => {
    const html = renderToStaticMarkup(
      createElement(BugReportForm, {
        onClose: noop,
        onOpenTracker: noop,
        crashError: { message: "TypeError: bad map state", stack: "at renderMap" },
      }),
    );
    expect(html).toContain("TypeError: bad map state");
    expect(html).toContain("Сообщение ошибки из предыдущего окна подставлено");
    expect(html).toContain("Стек вызовов попадёт только в дамп");
    expect(html).not.toContain("at renderMap");
    expect(html).not.toContain("<pre");
  });

  it("shows the personal tracker and recovery-code flow without exposing a public issue list", () => {
    const html = renderToStaticMarkup(
      createElement(BugTrackerDialog, { onClose: noop, onNewReport: noop }),
    );
    expect(html).toContain("Мои обращения");
    expect(html).toContain("Пока нет сохранённых обращений");
    expect(html).toContain("Добавить обращение по коду восстановления");
    expect(html).toContain("UUID.ключ");
    expect(html).toContain("Обновить список");
  });

  it("keeps the ordinary game overlay unchanged when the menu is closed", () => {
    const html = renderToStaticMarkup(
      createElement(GameDialogs, {
        overlay: NO_OVERLAY,
        ending: null,
        slowSave: false,
        mapIndex: 0,
        setOverlay: noop,
        onNew: noop,
        onTrial: noop,
        onDump: noop,
        onUpdates: noop,
        onMultiplayer: noop,
      }),
    );
    expect(html).toBe("");
  });
});
