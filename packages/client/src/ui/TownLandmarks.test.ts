import { townOf } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { startGame } from "../game/maps.ts";
import { featuredTownBuildings, TownLandmarks } from "./TownLandmarks.tsx";

afterEach(() => vi.unstubAllGlobals());

it("панорама берёт фактические постройки, показывает их статусы и ограничивает детали", () => {
  const state = startGame(0);
  const town = townOf(state, 0);
  if (town === undefined) throw new Error("Нет начального города");
  const featured = featuredTownBuildings(state, town);
  expect(featured.length).toBeGreaterThan(0);
  expect(featured.length).toBeLessThanOrEqual(4);
  expect(featured.every(({ status }) => status.kind !== "blocked")).toBe(true);
  const built = featured.findIndex(({ status }) => status.kind === "built");
  const available = featured.findIndex(({ status }) => status.kind === "available");
  expect(built < 0 || available < 0 || built < available).toBe(true);

  vi.stubGlobal("BUILDING_PICTURES", []);
  const onSelect = vi.fn<(buildingId: string) => void>();
  const empty = renderToStaticMarkup(createElement(TownLandmarks, { state, town, onSelect }));
  expect(empty.match(/class="town-landmark town-landmark-/g)).toHaveLength(featured.length);
  expect(empty).toContain('role="group"');
  expect(empty).toContain("выберите, чтобы перейти к управлению");
  expect(town.faction).toBe("castle");
  expect(empty).toContain('data-city-scene="castle-prototype"');
  expect(empty.match(/data-building-status="(?:built|available)"/g)).toHaveLength(featured.length);
  for (const [index, { building, status }] of featured.entries()) {
    expect(empty).toContain(`town-landmark-${status.kind}`);
    expect(empty).toContain(`data-building-id="${building.id}"`);
    expect(empty).toContain(`data-landmark-index="${index}"`);
    const label = status.kind === "built" ? "Построено" : "Доступно для постройки";
    expect(empty).toContain(
      `aria-label="${building.name}. ${label}. Перейти к управлению зданием."`,
    );
  }
  expect(empty).not.toContain("<img");
  expect(empty).toContain(featured[0]?.building.name ?? "");

  const otherFaction = renderToStaticMarkup(
    createElement(TownLandmarks, {
      state,
      town: { ...town, faction: "tower" },
      onSelect,
    }),
  );
  expect(otherFaction).not.toContain('data-city-scene="castle-prototype"');

  const first = featured[0]?.building;
  if (first === undefined) throw new Error("Нет заметного здания");
  vi.stubGlobal("BUILDING_PICTURES", [first.id]);
  const illustrated = renderToStaticMarkup(createElement(TownLandmarks, { state, town, onSelect }));
  expect(illustrated).toContain("data-building-id=");
  expect(illustrated).toContain(`building-${first.id}.png`);
});
