// Видимость, разведанная местность и память: docs/mechanics/01-adventure-map.md.
import { describe, expect, it } from "vitest";
import { createGame } from "./game.ts";
import { computerCommand } from "./opponent.ts";
import { CONTENT, fullyKnownTo } from "./testkit.ts";
import { TERRAIN_OBSTACLE } from "./map.ts";
import {
  emptyMapKnowledge,
  heroObservationsFor,
  heroViewRadius,
  isCellVisible,
  mapKnowledgeView,
  objectObservationsFor,
  terrainKnownTo,
  terrainVisibleTo,
  updateMapKnowledge,
  UNKNOWN_TERRAIN,
} from "./vision.ts";
import type { GameState, MapObjectDefinition } from "./types.ts";

const WIDTH = 16;
const HEIGHT = 16;
const TERRAIN = Array.from({ length: HEIGHT }, () => ".".repeat(WIDTH));
const ARMY = [{ creature: "militia", count: 10 }];

type Start = { readonly x: number; readonly y: number; readonly kind?: "human" | "computer" };

function game(starts: readonly Start[], objects: readonly MapObjectDefinition[] = []): GameState {
  const created = createGame(
    {
      id: "vision-test",
      name: "Обзор",
      terrain: TERRAIN,
      players: starts.map((start, index) => ({
        kind: start.kind ?? (index === 0 ? "human" : "computer"),
        hero: { x: start.x, y: start.y, army: ARMY },
      })),
      objects,
    },
    1,
    CONTENT,
  );
  if (!created.ok) {
    throw new Error(created.errors.map((error) => error.message).join("; "));
  }
  return created.state;
}

function cellVisible(state: GameState, x: number, y: number): boolean {
  return terrainVisibleTo(state, 0)[y]?.[x] === true;
}

describe("радиус обзора", () => {
  it("герой видит круг радиусом 4; «Разведка» добавляет по клетке за уровень", () => {
    const state = game([{ x: 5, y: 5 }]);
    const hero = state.heroes[0];
    if (hero === undefined) throw new Error("нет героя");

    for (const [level, radius] of [
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ] as const) {
      const skills = level === 0 ? [] : [{ id: "scouting" as const, level }];
      const sight = {
        ...state,
        heroes: state.heroes.map((candidate) => ({ ...candidate, skills })),
      };
      expect(heroViewRadius({ ...hero, skills })).toBe(radius);
      expect(cellVisible(sight, 5 + radius, 5)).toBe(true);
      expect(cellVisible(sight, 5 + radius + 1, 5)).toBe(false);
    }

    expect(cellVisible(state, 9, 9)).toBe(false);
    expect(terrainKnownTo(state, 0)[5]?.[9]).toBe(".");
    expect(terrainKnownTo(state, 0)[5]?.[10]).toBe(UNKNOWN_TERRAIN);
  });

  it("свой город видит радиус 2, чужой город обзора не даёт", () => {
    const ownTown: MapObjectDefinition = {
      type: "town",
      x: 12,
      y: 12,
      owner: 0,
      buildings: ["tavern"],
    };
    const friendly = game([{ x: 2, y: 2 }], [ownTown]);
    expect(isCellVisible(friendly, 0, { x: 14, y: 12 })).toBe(true);
    expect(isCellVisible(friendly, 0, { x: 14, y: 14 })).toBe(false);
    expect(isCellVisible(friendly, 0, { x: 15, y: 12 })).toBe(false);

    const foreign = game(
      [
        { x: 2, y: 2 },
        { x: 6, y: 2 },
      ],
      [{ ...ownTown, owner: 1 }],
    );
    expect(isCellVisible(foreign, 0, { x: 12, y: 12 })).toBe(false);
  });

  it("память о потерянном городе не продолжает давать текущий обзор", () => {
    const ownTown: MapObjectDefinition = {
      type: "town",
      x: 12,
      y: 12,
      owner: 0,
      buildings: ["tavern"],
    };
    const initial = game(
      [
        { x: 2, y: 2 },
        { x: 14, y: 14 },
      ],
      [ownTown],
    );
    const city = initial.objects.find((object) => object.type === "town");
    if (city === undefined) throw new Error("нет города");
    expect(isCellVisible(initial, 0, { x: 14, y: 12 })).toBe(true);

    const captured = updateMapKnowledge({
      ...initial,
      day: 2,
      objects: initial.objects.map((object) =>
        object.type === "town" ? { ...object, owner: 1 } : object,
      ),
    });
    expect(isCellVisible(captured, 0, { x: 14, y: 12 })).toBe(false);
    expect(
      objectObservationsFor(captured, 0).find(({ object }) => object.id === city.id),
    ).toMatchObject({
      current: false,
      seenDay: 1,
      object: { x: 12, y: 12, owner: 0 },
    });
  });
});

describe("память последнего наблюдения", () => {
  it("сохраняет невидимые отметки, показывает их как устаревшие и забывает пустую видимую клетку", () => {
    const initial = game(
      [
        { x: 2, y: 2 },
        { x: 6, y: 2 },
      ],
      [{ type: "pile", x: 5, y: 2, resource: "gold", amount: 8 }],
    );
    const pile = initial.objects.find((object) => object.type === "pile");
    if (pile === undefined) throw new Error("нет кучки");
    expect(objectObservationsFor(initial, 0)).toContainEqual({
      object: pile,
      current: true,
      seenDay: 1,
    });
    expect(
      heroObservationsFor(initial, 0).find((observation) => observation.hero.id === "B"),
    ).toMatchObject({ current: true, seenDay: 1, hero: { x: 6, y: 2 } });

    const hidden = updateMapKnowledge({
      ...initial,
      day: 3,
      heroes: initial.heroes.map((hero) =>
        hero.id === "A"
          ? { ...hero, x: 2, y: 10 }
          : hero.id === "B"
            ? { ...hero, x: 14, y: 14 }
            : hero,
      ),
    });
    expect(
      objectObservationsFor(hidden, 0).find((observation) => observation.object.id === pile.id),
    ).toMatchObject({ current: false, seenDay: 1, object: { x: 5, y: 2 } });
    expect(
      heroObservationsFor(hidden, 0).find((observation) => observation.hero.id === "B"),
    ).toMatchObject({ current: false, seenDay: 1, hero: { x: 6, y: 2 } });

    const seenAgain = updateMapKnowledge({
      ...hidden,
      day: 4,
      heroes: hidden.heroes.map((hero) =>
        hero.id === "A"
          ? { ...hero, x: 6, y: 2 }
          : hero.id === "B"
            ? { ...hero, x: 9, y: 2 }
            : hero,
      ),
      objects: hidden.objects.filter((object) => object.id !== pile.id),
    });
    expect(
      objectObservationsFor(seenAgain, 0).some((observation) => observation.object.id === pile.id),
    ).toBe(false);
    expect(
      heroObservationsFor(seenAgain, 0).find((observation) => observation.hero.id === "B"),
    ).toMatchObject({ current: true, seenDay: 4, hero: { x: 9, y: 2 } });
  });
});

describe("представление карты без скрытых сведений", () => {
  it("скрывает неразведанное и не передаёт игроку память соперника", () => {
    const state = game(
      [
        { x: 2, y: 2 },
        { x: 14, y: 14 },
      ],
      [
        { type: "pile", x: 12, y: 12, resource: "gold", amount: 8 },
        { type: "mine", x: 13, y: 12, kind: "sawmill" },
        { type: "town", x: 12, y: 14, owner: 1, buildings: ["tavern"] },
      ],
    );
    const myMemory = state.players[0]?.mapKnowledge;
    const rivalMemory = state.players[1]?.mapKnowledge;
    expect(rivalMemory?.rememberedObjects).toHaveLength(3);

    const view = mapKnowledgeView(state, 0);
    expect(view.map.terrain[12]?.[12]).toBe(TERRAIN_OBSTACLE);
    expect(view.objects).toEqual([]);
    expect(view.heroes.map((hero) => hero.owner)).toEqual([0]);
    expect(view.players[0]?.mapKnowledge).toEqual(myMemory);
    expect(view.players[1]?.mapKnowledge).toEqual(emptyMapKnowledge(state.map));
  });
});

describe("компьютер и скрытые сведения", () => {
  it("команда не зависит от неразведанного героя, объекта или рельефа", () => {
    const initial: GameState = {
      ...game(
        [
          { x: 2, y: 2 },
          { x: 14, y: 14, kind: "computer" },
        ],
        [{ type: "pile", x: 3, y: 2, resource: "gold", amount: 100 }],
      ),
      currentPlayer: 1,
    };
    const command = computerCommand(initial);
    expect(command).toMatchObject({ type: "moveHero", player: 1, path: ["NW", "NW"] });

    const hiddenVariant: GameState = {
      ...initial,
      map: {
        ...initial.map,
        terrain: initial.map.terrain.map((row, y) =>
          y === 1 ? `${row.slice(0, 2)}#${row.slice(3)}` : row,
        ),
      },
      heroes: initial.heroes.map((hero) => (hero.owner === 0 ? { ...hero, x: 1, y: 1 } : hero)),
      objects: initial.objects.map((object) => ({ ...object, x: 2, y: 1 })),
    };
    expect(computerCommand(hiddenVariant)).toEqual(command);
  });

  it("не прокладывает сегодняшние шаги к последней отметке за пределами видимости", () => {
    const remembered = fullyKnownTo(
      game([
        { x: 8, y: 14 },
        { x: 14, y: 14, kind: "computer" },
      ]),
      1,
    );
    const atNine = (x: number, y: number): GameState => ({
      ...remembered,
      currentPlayer: 1,
      heroes: remembered.heroes.map((hero) => {
        if (hero.owner === 0) return { ...hero, x, y };
        return { ...hero, army: [{ creature: "militia", count: 30 }] };
      }),
    });
    const state = atNine(9, 14);
    const command = computerCommand(state);
    expect(command).toEqual({
      type: "moveHero",
      player: 1,
      heroId: "B",
      path: ["W", "W", "W", "W"],
    });
    expect(computerCommand(atNine(9, 13))).toEqual(command);
    expect(terrainVisibleTo(state, 1)[14]?.[10]).toBe(true);
    expect(terrainVisibleTo(state, 1)[14]?.[9]).toBe(false);
  });
});
