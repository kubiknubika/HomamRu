// Враг ещё может нанять подкрепление после боя героя с охраной.
import { describe, expect, it } from "vitest";
import { army, duel, fullyKnownTo, put } from "./duelKit.ts";
import { NO_RESOURCES } from "./objects.ts";
import { chooseMapCommand } from "./opponent.ts";
import type { GameState, MapObjectDefinition } from "./types.ts";

function position(attacker: 0 | 1 = 0): GameState {
  const enemy = 1 - attacker;
  const town: MapObjectDefinition = {
    type: "town",
    x: 1,
    y: 2,
    owner: enemy,
    buildings: ["tavern", "fort", "militia-yard"],
  };
  const guard: MapObjectDefinition = {
    type: "guard",
    x: 4,
    y: 6,
    creature: "militia",
    count: 10,
  };
  const base = duel(
    [town, guard],
    army(attacker === 0 ? "militia:100" : "militia:140"),
    army(attacker === 1 ? "militia:100" : "militia:140"),
  );
  const state = {
    ...base,
    currentPlayer: attacker,
    players: base.players.map((player) => ({
      ...player,
      resources: { ...NO_RESOURCES, gold: player.id === enemy ? 20_000 : 0 },
    })),
    objects: base.objects.map((object) =>
      object.type === "town" ? { ...object, available: army("militia:30"), garrison: [] } : object,
    ),
  };
  const positioned =
    attacker === 0 ? put(put(state, "A", 4, 2), "B", 1, 2) : put(put(state, "B", 4, 2), "A", 1, 2);
  // Эти проверки изолируют прогноз найма; разведка полного рельефа исключает исследование края.
  return fullyKnownTo(positioned, attacker);
}

const guardMove = { type: "moveHero", player: 0, heroId: "A", path: ["S", "S", "S"] };

describe("наём противника перед боем с охраной", () => {
  it("не идёт к охраннику под удар врага, который может нанять войска в тот же день", () => {
    const state = position();
    const before = JSON.stringify(state);
    expect(chooseMapCommand(state)).toEqual({ type: "endTurn", player: 0 });
    expect(JSON.stringify(state)).toBe(before);
  });

  it("без денег или достаточного запаса существа не становятся новой угрозой", () => {
    const state = position();
    const noGold = {
      ...state,
      players: state.players.map((player) => ({ ...player, resources: NO_RESOURCES })),
    };
    const noStock = {
      ...state,
      objects: state.objects.map((object) =>
        object.type === "town" ? { ...object, available: army("militia:1") } : object,
      ),
    };
    expect(chooseMapCommand(noGold)).toEqual(guardMove);
    expect(chooseMapCommand(noStock)).toEqual(guardMove);
  });

  it("не учитывает наём в тот же день, когда противник уже ходил", () => {
    expect(chooseMapCommand(position(1))).toEqual({
      type: "moveHero",
      player: 1,
      heroId: "B",
      path: ["S", "S", "S"],
    });
  });

  it("не запрещает бой, если противник после найма не успеет дойти", () => {
    const state = position();
    const distant = put(
      {
        ...state,
        map: {
          ...state.map,
          width: 20,
          terrain: Array.from({ length: 8 }, () => ".".repeat(20)),
        },
        objects: state.objects.map((object) =>
          object.type === "town" ? { ...object, x: 18, y: 0 } : object,
        ),
      },
      "B",
      18,
      0,
    );
    expect(chooseMapCommand(distant)).toEqual(guardMove);
  });

  it("учитывает гарнизон врага в городе вместе с его армией", () => {
    const state = position();
    const garrison = {
      ...state,
      heroes: state.heroes.map((hero) =>
        hero.id === "B" ? { ...hero, army: army("militia:120") } : hero,
      ),
      objects: state.objects.map((object) =>
        object.type === "town" ? { ...object, garrison: army("militia:20") } : object,
      ),
    };
    expect(chooseMapCommand(garrison)).toEqual({ type: "endTurn", player: 0 });
  });

  it("не запрещает частичный путь, если бой с охраной будет не сегодня", () => {
    const state = position();
    const partial = {
      ...state,
      heroes: state.heroes.map((hero) => (hero.id === "A" ? { ...hero, movement: 100 } : hero)),
    };
    expect(chooseMapCommand(partial)).toEqual({
      type: "moveHero",
      player: 0,
      heroId: "A",
      path: ["S"],
    });
  });

  it("не меняет правило, если враг уже имеет нужный перевес без найма", () => {
    const state = position();
    const stronger = {
      ...state,
      heroes: state.heroes.map((hero) =>
        hero.id === "B" ? { ...hero, army: army("militia:160") } : hero,
      ),
    };
    expect(chooseMapCommand(stronger)).toEqual(guardMove);
  });
});
