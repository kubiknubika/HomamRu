import { fullyRevealedMapKnowledge, isCellVisible } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createMapNavigator } from "../game/mapNavigation.ts";
import { mapIndexOf, startGame } from "../game/maps.ts";
import { MapOverview } from "./MapOverview.tsx";

function fullyKnownToHuman(state: ReturnType<typeof startGame>): ReturnType<typeof startGame> {
  return {
    ...state,
    players: state.players.map((player) =>
      player.id === 0
        ? { ...player, mapKnowledge: fullyRevealedMapKnowledge(state, player.id) }
        : player,
    ),
  };
}

function overviewMarkup(
  mapId = "test-opponent",
  terrainPrefix?: string,
  reveal = true,
): {
  readonly html: string;
  readonly state: ReturnType<typeof startGame>;
} {
  const original = startGame(mapIndexOf(mapId));
  const edited =
    terrainPrefix === undefined
      ? original
      : {
          ...original,
          map: {
            ...original.map,
            terrain: original.map.terrain.map((row, y) =>
              y === 0 ? terrainPrefix + row.slice(terrainPrefix.length) : row,
            ),
          },
        };
  const state = reveal ? fullyKnownToHuman(edited) : edited;
  const navigation = createMapNavigator();
  navigation.connect(state.map.id, state.map.width, state.map.height, vi.fn());
  navigation.setViewport({
    mapId: state.map.id,
    mapWidth: state.map.width,
    mapHeight: state.map.height,
    x: 1,
    y: 1,
    width: 6,
    height: 4,
  });
  const html = renderToStaticMarkup(
    createElement(MapOverview, { state, navigation, onClose: vi.fn<() => void>() }),
  );
  return { html, state };
}

describe("обзорная карта", () => {
  it("показывает рельеф, объекты, героев и текущую область камеры", () => {
    const { html, state } = overviewMarkup();
    expect(html).toContain('role="dialog"');
    expect(html).toContain(`Обзор карты — ${state.map.name}`);
    expect(html.match(/data-terrain="land"/g) ?? []).toHaveLength(
      state.map.terrain.reduce(
        (count, row) => count + [...row].filter((tile) => tile === ".").length,
        0,
      ),
    );
    expect(html.match(/data-terrain="obstacle"/g) ?? []).toHaveLength(
      state.map.terrain.reduce(
        (count, row) => count + [...row].filter((tile) => tile === "#").length,
        0,
      ),
    );
    expect(html.match(/data-terrain="road"/g) ?? []).toHaveLength(
      state.map.terrain.reduce(
        (count, row) => count + [...row].filter((tile) => tile === "=").length,
        0,
      ),
    );
    expect(html.match(/data-terrain="rough"/g) ?? []).toHaveLength(
      state.map.terrain.reduce(
        (count, row) => count + [...row].filter((tile) => tile === "~").length,
        0,
      ),
    );
    expect(html).toContain('data-testid="map-overview-camera"');
    expect(html).toContain('data-testid="map-overview-target"');
    expect(html).toContain('class="map-overview-camera"');
    expect(html).toMatch(/class="map-overview-obstacle map-overview-(?:visible|remembered)"/);
    expect(html.match(/class="map-overview-hero-marker"/g)).toHaveLength(state.heroes.length);
  });

  it("помечает неизведанную местность вместо раскрытия полной карты", () => {
    const { html } = overviewMarkup("test-opponent", undefined, false);
    expect(html.match(/data-terrain="unknown"/g)?.length ?? 0).toBeGreaterThan(0);
    expect(html).toContain('data-visibility="unknown"');
    expect(html).toContain('data-visibility="visible"');
    expect(html).toContain("Известные герои: 1");
  });

  it("приглушает объекты и героев, показанные только по памяти", () => {
    const original = startGame(mapIndexOf("test-opponent"));
    const player = original.players.find((candidate) => candidate.id === 0);
    const enemy = original.heroes.find((candidate) => candidate.owner !== 0);
    if (player?.mapKnowledge === undefined || enemy === undefined) {
      throw new Error("нет состояния обзора для теста");
    }
    const hidden = Array.from({ length: original.map.height }, (_row, y) =>
      Array.from({ length: original.map.width }, (_column, x) => ({ x, y })),
    )
      .flat()
      .find((cell) => !isCellVisible(original, 0, cell));
    if (hidden === undefined) throw new Error("карта полностью видна");
    const exploredTerrain = [...player.mapKnowledge.exploredTerrain];
    const row = [...(exploredTerrain[hidden.y] ?? "")];
    row[hidden.x] = original.map.terrain[hidden.y]?.[hidden.x] ?? ".";
    exploredTerrain[hidden.y] = row.join("");
    const staleObject = {
      id: "remembered-pile",
      type: "pile" as const,
      x: hidden.x,
      y: hidden.y,
      resource: "gold" as const,
      amount: 17,
    };
    const staleHero = { ...enemy, x: hidden.x, y: hidden.y };
    const state = {
      ...original,
      players: original.players.map((candidate) =>
        candidate.id === 0
          ? {
              ...candidate,
              mapKnowledge: {
                ...player.mapKnowledge,
                exploredTerrain,
                rememberedObjects: [
                  ...player.mapKnowledge.rememberedObjects,
                  { object: staleObject, seenDay: 1 },
                ],
                rememberedHeroes: [
                  ...player.mapKnowledge.rememberedHeroes,
                  { hero: staleHero, seenDay: 2 },
                ],
              },
            }
          : candidate,
      ),
    };
    const navigation = createMapNavigator();
    navigation.connect(state.map.id, state.map.width, state.map.height, vi.fn());
    const html = renderToStaticMarkup(
      createElement(MapOverview, { state, navigation, onClose: vi.fn<() => void>() }),
    );
    expect(html).toContain('class="map-overview-stale" data-visibility="remembered"');
    expect(html).toContain("Последнее наблюдение: день 1");
    expect(html).toContain("Последнее наблюдение: день 2");
  });

  it("различает равнину, дорогу, трудную местность и преграду", () => {
    const { html } = overviewMarkup("test-opponent", ".=~#");
    expect(html).toContain('data-terrain="land"');
    expect(html).toContain('data-terrain="road"');
    expect(html).toContain('data-terrain="rough"');
    expect(html).toContain('data-terrain="obstacle"');
    for (const label of ["равнина", "дорога", "трудная местность", "преграда"]) {
      expect(html).toContain(label);
    }
  });

  it("рендерит обзор большой карты без обрезки её клеток", () => {
    const { html, state } = overviewMarkup("test-large");
    expect(html.match(/data-terrain="(?:land|obstacle|road|rough)"/g)).toHaveLength(
      state.map.width * state.map.height,
    );
    expect(html).toContain(`viewBox="0 0 ${state.map.width} ${state.map.height}"`);
  });

  it("не раскрывает только цветом состав карты: категории подписаны текстом", () => {
    const { html } = overviewMarkup();
    for (const label of [
      "равнина",
      "дорога",
      "трудная местность",
      "преграда",
      "город",
      "шахта",
      "охрана",
      "ресурсы",
      "герой / цвет игрока",
      "видимая область",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("Известные герои: 2");
    expect(html).toContain("Города: 2");
    expect(html).toContain("Стрелки выбирают клетку");
    expect(html).toContain("Игровые правила и состояние партии не меняются.");
  });
});
