import { townOf } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { mapIndexOf, startGame } from "../game/maps.ts";
import { createSession } from "../game/session.ts";
import { featuredTownBuildings } from "./TownLandmarks.tsx";
import { focusTownBuilding, TownScreen } from "./TownScreen.tsx";

it("связывает быстрые переходы панорамы с доступными строками управления зданиями", () => {
  const state = startGame(mapIndexOf("test-town"));
  const town = townOf(state, 0);
  if (town === undefined) throw new Error("нет проверочного города");
  const html = renderToStaticMarkup(
    createElement(TownScreen, { session: createSession(state), town, onSettings: () => {} }),
  );

  expect(html).toContain('role="group"');
  expect(html).toContain('tabindex="-1"');
  for (const { building, status } of featuredTownBuildings(state, town)) {
    expect(html.split(`data-building-id="${building.id}"`).length - 1).toBe(2);
    expect(html).toContain(`id="town-building-${building.id}"`);
    expect(html).toContain(`aria-controls="town-building-${building.id}"`);
    expect(html).toContain(`data-building-status="${status.kind}"`);
    const label = status.kind === "built" ? "Построено" : "Доступно для постройки";
    expect(html).toContain(
      `aria-label="${building.name}. ${label}. Перейти к управлению зданием."`,
    );
  }
});

it("прокручивает список к выбранной постройке и передаёт фокус её действию", () => {
  const focusAction = vi.fn<(options?: FocusOptions) => void>();
  const action = { focus: focusAction };
  const row = {
    dataset: { buildingId: "barracks" },
    getBoundingClientRect: () => ({ top: 260 }) as DOMRect,
    querySelector: () => action,
  };
  const container = {
    scrollTop: 40,
    getBoundingClientRect: () => ({ top: 100 }) as DOMRect,
    querySelectorAll: () => [row],
  } as unknown as HTMLDivElement;

  focusTownBuilding(container, "barracks");

  expect(container.scrollTop).toBe(200);
  expect(focusAction).toHaveBeenCalledWith({ preventScroll: true });
});

it("уже построенная строка получает фокус сама, неизвестный ID игнорируется", () => {
  const focusRow = vi.fn<(options?: FocusOptions) => void>();
  const row = {
    dataset: { buildingId: "town-hall" },
    getBoundingClientRect: () => ({ top: 220 }) as DOMRect,
    querySelector: () => null,
    focus: focusRow,
  };
  const container = {
    scrollTop: 12,
    getBoundingClientRect: () => ({ top: 100 }) as DOMRect,
    querySelectorAll: () => [row],
  } as unknown as HTMLDivElement;

  focusTownBuilding(container, "town-hall");
  expect(container.scrollTop).toBe(132);
  expect(focusRow).toHaveBeenCalledWith({ preventScroll: true });

  container.scrollTop = 7;
  focusTownBuilding(container, "not-in-this-town");
  expect(container.scrollTop).toBe(7);
});
