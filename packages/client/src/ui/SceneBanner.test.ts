import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Ending } from "../game/view.ts";
import { GameDialogs, NO_OVERLAY } from "./GameDialogs.tsx";
import { sceneBanner, SceneBanner } from "./SceneBanner.tsx";
import { ProblemScreen, StartScreen, UnreadableScreen } from "./StartScreens.tsx";

const noop = () => {};
const start = {
  adapted: false,
  confirming: false,
  onUpdates: noop,
  onMultiplayer: noop,
  onContinue: noop,
  onAskNew: noop,
  onNew: noop,
  onCancel: noop,
};
function game(ending: Ending | null, menu = false): string {
  return renderToStaticMarkup(
    createElement(GameDialogs, {
      overlay: menu ? { kind: "menu" } : NO_OVERLAY,
      ending,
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
}

afterEach(() => vi.unstubAllGlobals());

describe("декоративные сцены меню и исходов", () => {
  it("возвращает только точные доступные виды, не подменяя один исход другим", () => {
    expect(sceneBanner("menu", ["menu"])).toContain("assets/ui/scene-menu.jpg");
    expect(sceneBanner("defeat", ["victory"])).toBeUndefined();
    expect(sceneBanner("victory", [])).toBeUndefined();
    expect(sceneBanner("../menu" as "menu", ["../menu"])).toBeUndefined();
    expect(renderToStaticMarkup(createElement(SceneBanner, { kind: "victory" }))).toBe("");
  });

  it("оформляет запуск и меню, сохраняя кнопки и предупреждение об адаптации", () => {
    vi.stubGlobal("SCENE_PICTURES", ["menu", "victory", "defeat"]);
    const html = renderToStaticMarkup(createElement(StartScreen, { ...start, adapted: true }));
    expect(html).toContain("assets/ui/scene-menu.jpg");
    expect(html).toContain('class="dialog start-screen-dialog"');
    for (const text of [
      "Продолжить",
      "Новая игра",
      "Сетевая игра",
      "Настройки игры",
      "Сохранение сделано другой версией",
    ])
      expect(html).toContain(text);
    const menu = game(null, true);
    expect(menu).toContain("assets/ui/scene-menu.jpg");
    expect(menu).toContain('class="dialog game-menu-dialog"');
    for (const text of [
      "Вернуться в игру",
      "Новая игра",
      "Проверочный бой",
      "Проверочная осада",
      "Сетевая игра",
      "Настройки игры",
      "Сохранить дамп",
    ])
      expect(menu).toContain(text);
    expect(html).toContain('aria-hidden="true"');
  });

  it("не отвлекает изображением от подтверждения или ошибок сохранения", () => {
    vi.stubGlobal("SCENE_PICTURES", ["menu"]);
    const confirm = renderToStaticMarkup(
      createElement(StartScreen, { ...start, confirming: true }),
    );
    const corrupt = renderToStaticMarkup(
      createElement(ProblemScreen, { note: null, onNew: noop, onDump: noop }),
    );
    const unreadable = renderToStaticMarkup(
      createElement(UnreadableScreen, { note: null, onNew: noop, onDump: noop, onRetry: noop }),
    );
    for (const html of [confirm, corrupt, unreadable]) expect(html).not.toContain("scene-menu.jpg");
    expect(confirm).toContain('class="dialog new-game-confirmation-dialog"');
    expect(corrupt).toContain('class="dialog save-recovery-dialog"');
    expect(unreadable).toContain('class="dialog save-recovery-dialog"');
    expect(confirm).toContain("Текущая партия будет потеряна");
    expect(corrupt).toContain("Сохранение повреждено");
    expect(unreadable).toContain("прочитать его не удалось");
    expect(unreadable).toContain("новая игра может перезаписать старую партию");
  });

  it("сообщает об ошибке дампа на обоих экранах сохранения", () => {
    const actions = { note: "Ошибка дампа", onNew: noop, onDump: noop };
    const unreadable = renderToStaticMarkup(
      createElement(UnreadableScreen, { ...actions, onRetry: noop }),
    );
    const corrupt = renderToStaticMarkup(createElement(ProblemScreen, actions));
    for (const html of [unreadable, corrupt]) {
      expect(html).toContain('role="alert"');
      expect(html).toContain("Ошибка дампа");
      expect(html).toContain("Сохранить дамп");
    }
  });

  it("показывает только соответствующий исходу рисунок и сохраняет причины, победителя и действия", () => {
    vi.stubGlobal("SCENE_PICTURES", ["menu", "victory", "defeat"]);
    const victory = game({ kind: "victory", days: 8, reason: "time" });
    const defeat = game({ kind: "defeat", reason: "nothing", winner: 2 });
    expect(victory).toContain("scene-victory.jpg");
    expect(victory).toContain('class="dialog victory"');
    expect(victory).not.toContain("scene-defeat.jpg");
    expect(victory).toContain("Срок карты вышел.");
    expect(victory).toContain("Дней в партии: 8");
    expect(defeat).toContain("scene-defeat.jpg");
    expect(defeat).toContain('class="dialog defeat"');
    expect(defeat).not.toContain("scene-victory.jpg");
    expect(defeat).toContain("Победил игрок 3");
    expect(defeat).toContain("Новая игра");
  });

  it("при пустом наборе не запрашивает картинки и оставляет все тексты и кнопки", () => {
    vi.stubGlobal("SCENE_PICTURES", []);
    const html = [
      renderToStaticMarkup(createElement(StartScreen, start)),
      game(null, true),
      game({ kind: "defeat", reason: "townless" }),
    ];
    for (const item of html) expect(item).not.toContain("<img");
    expect(html[0]).toContain("Продолжить");
    expect(html[1]).toContain("Проверочная осада");
    expect(html[2]).toContain("Семь дней без города.");
  });
});
