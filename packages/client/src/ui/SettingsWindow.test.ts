import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsWindow } from "./SettingsWindow.tsx";

const props = {
  channel: "stable" as const,
  style: "classic" as const,
  styleError: false,
  storageError: false,
  message: null,
  isAndroid: false,
  onChannel: () => {},
  onStyle: () => {},
  onCheck: () => {},
  onDone: () => {},
};
afterEach(() => vi.unstubAllGlobals());

describe("настройки и их оформление", () => {
  it("сохраняет все настройки, предупреждения о канале и доступные названия без изображений", () => {
    vi.stubGlobal("HUD_PICTURES", []);
    const html = renderToStaticMarkup(createElement(SettingsWindow, props));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="Разделы настроек"');
    for (const text of [
      "Готово",
      "Звук",
      "Музыка:",
      "Эффекты:",
      "Выключить музыку",
      "Выключить эффекты",
      "Значки ресурсов",
      "Наши значки",
      "Saint11",
      "FiveM",
      "Unknown Horizons",
      "Обновления игры",
      "Обычные",
      "Все новые, включая пробные",
      "повредить сохранение",
      "После пробной версии",
    ])
      expect(html).toContain(text);
    expect(html).not.toContain("assets/ui/hud-setting-");
    expect(html).not.toContain("Проверить сейчас");
    expect(html.match(/name="resource-style"/g) ?? []).toHaveLength(4);
    expect(html.match(/name="update-channel"/g) ?? []).toHaveLength(2);
  });

  it("показывает только существующие декоративные рисунки и предупреждения сохранения", () => {
    vi.stubGlobal("HUD_PICTURES", ["setting-music", "setting-updates"]);
    const html = renderToStaticMarkup(
      createElement(SettingsWindow, {
        ...props,
        styleError: true,
        storageError: true,
        message: "Проверяем обновления…",
        isAndroid: true,
      }),
    );
    expect(html).toContain("assets/ui/hud-setting-music.png");
    expect(html).toContain("assets/ui/hud-setting-updates.png");
    expect(html).not.toContain("assets/ui/hud-setting-effects.png");
    expect(html).toContain('alt=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("Не удалось сохранить выбор значков.");
    expect(html).toContain("Не удалось сохранить выбор.");
    expect(html).toContain('role="alert"');
    expect(html).toContain('role="status"');
    expect(html).toContain("Проверить сейчас");
  });
});
