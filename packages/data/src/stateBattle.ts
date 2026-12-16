/** Чтение и согласование сохранённого боя с армиями партии. */
import { isMachine } from "@homamru/core";
import type { CreatureDefinition, HeroState, MapBattle, ObjectState } from "@homamru/core";
import { defenderArmy } from "./statePlayers.ts";
import { DEFAULTS, mapBattleSchema } from "./stateSchemas.ts";

export function readBattle(
  raw: unknown,
  heroes: readonly HeroState[],
  objects: readonly ObjectState[],
  creatures: readonly CreatureDefinition[],
): MapBattle | null {
  const battle = mapBattleSchema.safeParse(raw);
  if (!battle.success) {
    return DEFAULTS.battle;
  }
  const { heroId, state } = battle.data;
  const hero = heroes.find((candidate) => candidate.id === heroId);
  const defender = defenderArmy(battle.data, heroes, objects);
  if (hero === undefined || defender === null) {
    return DEFAULTS.battle;
  }
  const expected = [
    ...hero.army.map((stack) => ({ side: 0, ...stack })),
    ...defender.map((stack) => ({ side: 1, ...stack })),
  ];
  // Катапульта осады и клоны (71-spells-life.md) — не из армии героя: в сверку не входят.
  const fighters = state.stacks.filter((stack) => !isMachine(stack) && stack.cloneOf === undefined);
  const fits =
    fighters.length === expected.length &&
    fighters.every((stack, index) => {
      const want = expected[index];
      return (
        stack.side === want?.side &&
        stack.creature.id === want.creature &&
        stack.initialCount === want.count
      );
    });
  if (!fits) {
    return DEFAULTS.battle;
  }
  // Цена, прирост и уровень существ боя — те же, что у существ партии: в старых записях их нет.
  const stacks = state.stacks.map((stack) => {
    const ours = creatures.find((creature) => creature.id === stack.creature.id);
    const { price = stack.creature.price, growth = stack.creature.growth } = ours ?? {};
    // Уровня существа в старых записях тоже нет (71-spells-life.md).
    const level = ours?.level ?? stack.creature.level;
    const creature = {
      ...stack.creature,
      price,
      growth,
      ...(level === undefined ? {} : { level }),
    };
    return { ...stack, creature };
  });
  return { ...battle.data, state: { ...state, stacks } };
}
