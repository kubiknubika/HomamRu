/** Журнал боя для игрока: события одной команды одной строкой. */
import {
  attackOf,
  defenseOf,
  findStack,
  isMachine,
  luckOf,
  moraleOf,
  speedOf,
} from "@homamru/core";
import type { BattleEvent, BattleState, StackState } from "@homamru/core";
import { effectsText } from "./battleSpells.ts";

const STRIKE_VERBS = { melee: "бьёт", retaliation: "отвечает", shot: "стреляет" } as const;

const TOWER_NAMES = {
  keep: "Главная башня",
  upperTower: "Верхняя башня",
  lowerTower: "Нижняя башня",
} as const;

const PART_NAMES = {
  wall1: "стена",
  wall2: "стена",
  wall3: "стена",
  wall4: "стена",
  gate: "ворота",
  keep: "главная башня",
  upperTower: "верхняя башня",
  lowerTower: "нижняя башня",
} as const;

const FIELD_NAMES = {
  forceField: "Силовое поле",
  fireWall: "Стена огня",
  quicksand: "Зыбучие пески",
  mine: "Мина",
} as const;

function describeEvent(
  event: BattleEvent,
  nameOf: (id: string) => string,
  playerSide: 0 | 1,
): string | null {
  switch (event.type) {
    case "roundStarted":
      return `Раунд ${event.round}`;
    case "stackFroze":
      return `${nameOf(event.stackId)}: низкий боевой дух, ход пропущен`;
    case "strike": {
      const luck = event.lucky ? ", удача" : "";
      const who = `${nameOf(event.attackerId)} ${STRIKE_VERBS[event.kind]}`;
      return `${who}: ${nameOf(event.targetId)}, урон ${event.damage}${luck}, погибло ${event.killed}`;
    }
    case "stackDied":
      return `${nameOf(event.stackId)}: отряд погиб`;
    case "stackWaits":
      return `${nameOf(event.stackId)} ждёт`;
    case "stackDefends":
      return `${nameOf(event.stackId)} защищается: защита +${event.bonus}`;
    case "moraleTurn":
      return `${nameOf(event.stackId)}: высокий боевой дух, ещё один ход`;
    case "towerShot":
      return `${TOWER_NAMES[event.tower]} стреляет: ${nameOf(event.targetId)}, урон ${event.damage}, погибло ${event.killed}`;
    case "catapultShot": {
      if (event.damage === 0) {
        return `Катапульта: ${PART_NAMES[event.hit]}, без урона`;
      }
      return `Катапульта: ${PART_NAMES[event.hit]}, ${event.left === 0 ? "разрушено" : "повреждено"}`;
    }
    case "fieldCast":
      return `${event.side === playerSide ? "Вы колдуете" : "Противник колдует"} «${event.name}»`;
    case "fieldPlaced":
      // Чужие пески и мины скрыты: где они и сколько их, журнал не говорит.
      if (event.kind === "quicksand" || event.kind === "mine") {
        return event.side === playerSide
          ? `${FIELD_NAMES[event.kind]}: клеток — ${event.cells.length}`
          : null;
      }
      return `${FIELD_NAMES[event.kind]}: клеток — ${event.cells.length}`;
    case "fieldRemoved":
      if (event.kind === "quicksand" || event.kind === "mine") {
        return null;
      }
      return `${FIELD_NAMES[event.kind]}: ${event.reason === "expired" ? "срок вышел" : "убрано"}`;
    case "trapDamage":
      return `${FIELD_NAMES[event.kind]}: ${nameOf(event.stackId)}, урон ${event.damage}, погибло ${event.killed}`;
    case "stackRaised":
      return `${nameOf(event.stackId)}: поднято ${event.raised} (${event.lasting ? "насовсем" : "до конца боя"}), стало ${event.left}`;
    case "cloneCreated":
      return `${nameOf(event.stackId)}: появился клон`;
    case "cloneGone":
      return `${nameOf(event.stackId)}: клон исчез — ${event.reason === "expired" ? "вышел срок" : "заклинание снято"}`;
    case "stackSacrificed":
      return `${nameOf(event.stackId)}: отряд отдан в жертву`;
    case "stackStuck":
      return `${nameOf(event.stackId)} увяз в зыбучих песках`;
    case "obstacleRemoved":
      return "Препятствие убрано";
    case "wallShaken":
      return `Землетрясение: ${PART_NAMES[event.part]}, ${event.left === 0 ? "разрушено" : "повреждено"}`;
    case "stackTeleported":
      return `${nameOf(event.stackId)} перенесён`;
    case "berserkTurn":
      return event.targetId === null
        ? `${nameOf(event.stackId)}: берсерк, бить некого`
        : `${nameOf(event.stackId)}: берсерк, нападает на ближайшего — ${nameOf(event.targetId)}`;
    case "spellReflected":
      return `Волшебное зеркало: «${event.name}» отражено на ${nameOf(event.toId)}`;
    case "stackBlind":
      return `${nameOf(event.stackId)}: слепота, ход пропущен`;
    case "fireShield":
      return `Огненный щит: ${nameOf(event.targetId)}, урон ${event.damage}, погибло ${event.killed}`;
    case "moatDamage":
      return `${nameOf(event.stackId)} во рву: урон ${event.damage}, погибло ${event.killed}`;
    case "spellCast": {
      const who = event.side === playerSide ? "Вы колдуете" : "Противник колдует";
      const { outcome } = event;
      const what =
        outcome.kind === "damage"
          ? `урон ${outcome.damage}, погибло ${outcome.killed}`
          : outcome.kind === "heal"
            ? `вылечено ${outcome.healed}`
            : outcome.kind === "dispel"
              ? "заклинания сняты"
              : event.spell === "frenzy"
                ? "действует до следующего действия отряда"
                : outcome.rounds === 0
                  ? "действует до конца боя"
                  : `действует раундов: ${outcome.rounds}`;
      return `${who} «${event.name}»: ${nameOf(event.targetId)}, ${what}`;
    }
    case "spellMissed": {
      const who = event.side === playerSide ? "Вы колдуете" : "Противник колдует";
      return `${who} «${event.name}»: никого не задело`;
    }
    case "effectEnded":
      return `${nameOf(event.stackId)}: «${event.name}» больше не действует`;
    case "sideFled":
      return event.side === playerSide ? "Вы бежали с поля боя" : "Противник бежал";
    case "stackTurn":
    case "stackMoved":
    case "battleEnded":
      return null;
  }
}

/**
 * Строка журнала по событиям команды. Если ничего, кроме перемещения, не случилось —
 * строка о перемещении.
 */
export function describeEvents(
  events: readonly BattleEvent[],
  state: BattleState,
  playerSide: 0 | 1 = 0,
): string {
  // В бою у сторон бывают одинаковые существа — в журнале сказано, чей отряд.
  const nameOf = (id: string): string => {
    const stack = findStack(state, id);
    return stack === undefined
      ? id
      : `${stack.creature.name} (${stack.side === playerSide ? "ваш" : "враг"})`;
  };
  const parts: string[] = [];
  // Боевой дух — в начале строки: он объясняет, почему отряд ходит снова или пропускает ход.
  const morale: string[] = [];
  for (const event of events) {
    const text = describeEvent(event, nameOf, playerSide);
    if (text !== null) {
      (event.type === "moraleTurn" || event.type === "stackFroze" ? morale : parts).push(text);
    }
  }
  const moved = events.find((event) => event.type === "stackMoved");
  if (moved !== undefined && !events.some((event) => event.type === "strike")) {
    parts.unshift(`${nameOf(moved.stackId)} перемещается`);
  }
  return [...morale, ...parts].join("; ");
}

/**
 * Сколько существ отряд потерял в бою. Бежавшая сторона теряет армию целиком,
 * как в Heroes 3 (docs/mechanics/11-battle-turns.md).
 */
export function lostCount(state: BattleState, stack: StackState): number {
  const fled = state.result?.reason === "fled" && state.result.winner !== stack.side;
  return fled ? stack.initialCount : stack.initialCount - stack.count;
}

/** Те же характеристики отдельными пунктами — для подробного просмотра. */
export function describeStackParts(state: BattleState, stack: StackState): string[] {
  const { creature } = stack;
  if (isMachine(stack)) {
    return [
      `Катапульта: здоровье ${stack.firstHealth} из ${creature.health}, защита ${defenseOf(state, stack)}, выстрелов ${stack.shots}. Сама стреляет по стене в начале раунда. Не ходит и не отвечает на удар.`,
    ];
  }
  // «Жажда крови» прибавляет атаку только в ближнем бою, «Точность» — только при стрельбе.
  const shot = attackOf(state, stack, "shot");
  const melee = attackOf(state, stack, "melee");
  const parts = [
    `${creature.name}${stack.cloneOf === undefined ? "" : " (клон, гибнет от любого урона)"}: ${stack.count} из ${stack.initialCount}`,
    melee === shot ? `атака ${shot}` : `атака ${shot} (в ближнем бою ${melee})`,
    `защита ${defenseOf(state, stack)}`,
    `урон ${creature.damageMin}–${creature.damageMax}`,
    `здоровье ${stack.firstHealth} из ${creature.health}`,
    `скорость ${speedOf(stack)}`,
  ];
  if ((stack.raised ?? 0) > 0) {
    parts.push(`поднято до конца боя: ${stack.raised ?? 0}`);
  }
  if (creature.flying) {
    parts.push("летает");
  }
  if (creature.shots > 0) {
    parts.push(`стрелок, выстрелов ${stack.shots} из ${creature.shots}`);
  }
  if (stack.retaliated) {
    parts.push("уже отвечал на удар");
  }
  // Удача и боевой дух отряда — когда заклинания сделали их не такими, как у армии.
  const side = state.sides[stack.side];
  if (luckOf(state, stack) !== side.luck) {
    parts.push(`удача ${luckOf(state, stack)}`);
  }
  if (moraleOf(state, stack) !== side.morale) {
    parts.push(`боевой дух ${moraleOf(state, stack)}`);
  }
  const spells = effectsText(stack);
  if (spells !== null) {
    parts.push(`заклинания: ${spells}`);
  }
  return parts;
}

/** Прежняя строка над панелью боя не меняется. */
export function describeStack(state: BattleState, stack: StackState): string {
  return describeStackParts(state, stack).join(" · ");
}
