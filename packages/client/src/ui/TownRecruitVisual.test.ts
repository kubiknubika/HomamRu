import { townOf } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { mapIndexOf, startGame } from "../game/maps.ts";
import { createSession } from "../game/session.ts";
import { TownScreen } from "./TownScreen.tsx";

it("выделяет выбранное количество найма, не меняя его текст", () => {
  const state = startGame(mapIndexOf("test-town"));
  const town = townOf(state, 0);
  if (town === undefined) throw new Error("нет проверочного города");
  const html = renderToStaticMarkup(
    createElement(TownScreen, { session: createSession(state), town, onSettings: () => {} }),
  );
  expect(html).toContain('class="town-recruit-choice"');
  expect(html).toContain('class="town-recruit-count"');
  expect(html).toContain("Выбрано:");
  expect(html).toContain("золота");
  expect(html.replaceAll("<!-- -->", "")).toMatch(
    /Выбрано: <span class="town-recruit-count">0<\/span> —/,
  );
});
