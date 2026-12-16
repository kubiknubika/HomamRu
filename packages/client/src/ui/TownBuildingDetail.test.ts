import { townOf } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { createSession } from "../game/session.ts";
import { startGame } from "../game/maps.ts";
import { buildingStatus } from "../game/townTexts.ts";
import { TownBuildingDetail } from "./TownBuildingDetail.tsx";

afterEach(() => vi.unstubAllGlobals());

it("shows a build action and cost for available landmarks, and built status for completed ones", () => {
  const state = startGame(0);
  const town = townOf(state, 0);
  if (town === undefined) throw new Error("Нет начального города");
  const available = state.buildings.find(
    (building) => buildingStatus(state, town, building).kind === "available",
  );
  const built = state.buildings.find(
    (building) => buildingStatus(state, town, building).kind === "built",
  );
  if (available === undefined || built === undefined) {
    throw new Error("Для проверки нужны доступное и построенное здания");
  }
  vi.stubGlobal("BUILDING_PICTURES", []);
  const session = createSession(state);
  const renderDetail = (buildingId: string) =>
    renderToStaticMarkup(
      createElement(TownBuildingDetail, {
        session,
        state,
        town,
        buildingId,
        onClose: () => {},
      }),
    );

  const availableMarkup = renderDetail(available.id);
  expect(availableMarkup).toContain(`aria-label="Здание ${available.name}"`);
  expect(availableMarkup).toContain('aria-label="Закрыть сведения о здании"');
  expect(availableMarkup).toContain("Цена:");
  expect(availableMarkup).toContain('class="town-button town-building-detail-build"');
  expect(availableMarkup).toContain("Построить");

  const builtMarkup = renderDetail(built.id);
  expect(builtMarkup).toContain('class="town-building-detail-status town-building-detail-built"');
  expect(builtMarkup).toContain("Построено");
  expect(builtMarkup).not.toContain('class="town-button town-building-detail-build"');
});
