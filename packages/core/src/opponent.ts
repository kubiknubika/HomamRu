/**
 * Компьютерный игрок на карте: по состоянию партии выбирает одну следующую команду.
 * Случайных чисел не тратит: при одном состоянии команда одна и та же.
 * Спецификация: docs/mechanics/42-opponent.md.
 */
import { guardBattleCommand } from "./battleAuto.ts";
import { guardWatching } from "./guards.ts";
import { movementFor } from "./heroIds.ts";
import { heroChoosingSkill } from "./hero.ts";
import { BOOK_PRICE, learnableSpells } from "./magic.ts";
import { armyValue } from "./army.ts";
import { heroStrength, recruitSafeGuard, townUnder, weeklySafe } from "./opponentRisk.ts";
import { accepted, townCommand, townsOf } from "./opponentTown.ts";
import { findOpponentPath } from "./pathfinding.ts";
import type { PathResult } from "./pathfinding.ts";
import type { Command, GameState, HeroState, ObjectState, Position, TownState } from "./types.ts";

/** За сколько дней враг должен дойти до города, чтобы герой пошёл его оборонять. */
const THREAT_DAYS = 2;
/** Гарнизон не меньше стольких процентов армии героя — герой идёт за ним в город. */
const REFILL_PERCENT = 60;
/** За столько дней до срока отстающий компьютер может рискнуть равной армией. */
const LATE_RISK_DAYS = 28;
/** В последнюю неделю допускается небольшой недобор относительно армии защитника. */
const FINAL_RISK_DAYS = 7;
const FINAL_RISK_PERCENT = 99;
const PERCENT = 100;

type FoundPath = Extract<PathResult, { found: true }>;

interface Target {
  readonly path: FoundPath;
  /** Сила защитников цели: сумма цен найма. */
  readonly strength: number;
}

interface CellTarget extends Target {
  readonly cell: Position;
}

function pathTo(state: GameState, hero: HeroState, cell: Position): FoundPath | undefined {
  const path = findOpponentPath(state, hero.id, cell);
  return path.found && path.steps.length > 0 ? path : undefined;
}

function at(hero: HeroState, cell: Position): boolean {
  return hero.x === cell.x && hero.y === cell.y;
}

function heroAt(state: GameState, cell: Position): HeroState | undefined {
  return state.heroes.find((hero) => at(hero, cell));
}

/** Хватает ли перевеса, чтобы напасть на цель такой силы. */
function canBeat(state: GameState, hero: HeroState, strength: number): boolean {
  return armyValue(state, hero.army) * PERCENT >= strength * state.opponent.advantagePercent;
}

/** Сила всех армий игрока по тому же критерию, что и победа по сроку. */
function totalArmy(state: GameState, owner: number): number {
  const heroes = state.heroes
    .filter((hero) => hero.owner === owner)
    .reduce((total, hero) => total + armyValue(state, hero.army), 0);
  const garrisons = townsOf(state, owner).reduce(
    (total, town) => total + armyValue(state, town.garrison),
    0,
  );
  return heroes + garrisons;
}

/** Перед сроком отстающий может напасть равной, а на последней неделе почти равной армией. */
function canRisk(state: GameState, hero: HeroState, enemy: HeroState): boolean {
  const limit = state.map.daysLimit;
  return (
    limit !== undefined &&
    limit - state.day <= LATE_RISK_DAYS &&
    totalArmy(state, hero.owner) < totalArmy(state, enemy.owner) &&
    (armyValue(state, hero.army) >= heroStrength(state, enemy) ||
      (limit - state.day < FINAL_RISK_DAYS &&
        armyValue(state, hero.army) * PERCENT >= heroStrength(state, enemy) * FINAL_RISK_PERCENT))
  );
}

/** Сколько календарных дней до города с учётом того, ходил ли враг сегодня. */
function enemyDaysToTown(state: GameState, enemy: HeroState, town: TownState): number | undefined {
  const alreadyMoved = enemy.owner < state.currentPlayer;
  const future = alreadyMoved
    ? {
        ...state,
        heroes: state.heroes.map((hero) =>
          hero.id === enemy.id ? { ...hero, movement: movementFor(hero.skills) } : hero,
        ),
      }
    : state;
  const path = findOpponentPath(future, enemy.id, town);
  return path.found ? path.days + (alreadyMoved ? 1 : 0) : undefined;
}

/**
 * Оборона: враг может дойти до моего города за два дня, а мой герой с гарнизоном сильнее его.
 * Если врага можно победить с перевесом — идти на него; иначе — в город и стоять там.
 * `null` — обороняться не от кого.
 */
function defencePath(state: GameState, hero: HeroState): FoundPath | undefined | null {
  const mine = armyValue(state, hero.army);
  const enemies = state.heroes.filter((other) => other.owner !== hero.owner);
  for (const town of townsOf(state, hero.owner)) {
    const threat = enemies.find((enemy) => {
      const days = enemyDaysToTown(state, enemy, town);
      const near = days !== undefined && days <= THREAT_DAYS;
      return near && mine + armyValue(state, town.garrison) > armyValue(state, enemy.army);
    });
    if (threat !== undefined) {
      const strike =
        canBeat(state, hero, heroStrength(state, threat)) || canRisk(state, hero, threat)
          ? pathTo(state, hero, threat)
          : undefined;
      return strike ?? pathTo(state, hero, town);
    }
  }
  return null;
}

/**
 * Смертельная угроза: герой стоит в своём городе, а врага, который дойдёт за два дня,
 * не побить даже вместе с гарнизоном. Тогда герой остаётся в городе (шаг 7.7).
 */
function doomedAtHome(state: GameState, hero: HeroState): boolean {
  const town = townUnder(state, hero);
  if (town === undefined) {
    return false;
  }
  const garrison = armyValue(state, town.garrison);
  const mine = armyValue(state, hero.army) + garrison;
  return state.heroes.some((enemy) => {
    if (enemy.owner === hero.owner || armyValue(state, enemy.army) <= mine) {
      return false;
    }
    const days = enemyDaysToTown(state, enemy, town);
    return days !== undefined && days <= THREAT_DAYS;
  });
}

/** Есть ли герою зачем идти в свой город: купить книгу (золота хватает) или выучить заклинания. */
function teaches(state: GameState, hero: HeroState, town: TownState): boolean {
  if (
    learnableSpells(state, { ...hero, spells: hero.book ? hero.spells : [] }, town).length === 0
  ) {
    return false;
  }
  return hero.book || (state.players[hero.owner]?.resources.gold ?? 0) >= BOOK_PRICE;
}

/** Берётся ли объект без боя: кучка, не своя шахта, пустой чужой город — вне зоны охранника. */
function isFree(state: GameState, hero: HeroState, object: ObjectState): boolean {
  if (object.type === "guard" || guardWatching(state, object.x, object.y) !== undefined) {
    // В зоне охранника без боя не обойтись.
    return false;
  }
  if (object.type === "pile") {
    return true;
  }
  if (object.owner === hero.owner) {
    // Свой город с гильдией — тоже цель: купить книгу или выучить новое (63-opponent-magic.md).
    return object.type === "town" && !at(hero, object) && teaches(state, hero, object);
  }
  const empty = object.type === "mine" || object.garrison.length === 0;
  return empty && heroAt(state, object) === undefined;
}

function nearest<T extends { readonly path: FoundPath }>(items: readonly T[]): T | undefined {
  return items.toSorted((a, b) => a.path.cost - b.path.cost)[0];
}

/** Сила того, на что можно напасть; `undefined` — объект не цель нападения. */
function strengthOf(state: GameState, hero: HeroState, object: ObjectState): number | undefined {
  if (object.type === "guard") {
    return armyValue(state, [object]);
  }
  if (object.type !== "town" || object.owner === hero.owner) {
    return undefined;
  }
  // Герой в городе обороняется вместе с гарнизоном: он считается как герой.
  const defended = object.garrison.length > 0 && heroAt(state, object) === undefined;
  return defended ? armyValue(state, object.garrison) : undefined;
}

/** Всё, на что можно напасть: охранники, чужие герои, чужие города с гарнизоном. */
function attackTargets(state: GameState, hero: HeroState): Target[] {
  const targets: Target[] = [];
  const add = (cell: Position, strength: number): void => {
    const path = pathTo(state, hero, cell);
    if (path !== undefined) {
      targets.push({ path, strength });
    }
  };
  for (const object of state.objects) {
    const strength = strengthOf(state, hero, object);
    if (strength !== undefined) {
      add(object, strength);
    }
  }
  for (const enemy of state.heroes.filter((other) => other.owner !== hero.owner)) {
    add(enemy, heroStrength(state, enemy));
  }
  return targets;
}

/** Самая слабая цель, которую можно победить; при равной силе — ближайшая. */
function attackPath(state: GameState, hero: HeroState): FoundPath | undefined {
  const beatable = attackTargets(state, hero).filter(
    (target) => canBeat(state, hero, target.strength) && recruitSafeGuard(state, hero, target.path),
  );
  return beatable.toSorted((a, b) => a.strength - b.strength || a.path.cost - b.path.cost)[0]?.path;
}

function pathsTo(state: GameState, hero: HeroState, cells: readonly Position[]): CellTarget[] {
  return cells.flatMap((cell) => {
    const path = pathTo(state, hero, cell);
    return path === undefined ? [] : [{ path, strength: 0, cell }];
  });
}

/** Хеш состояния жребия и клетки; генератор не продвигается и состояние не меняется. */
function targetHash(state: GameState, cell: Position): number {
  let hash = (state.rng.s ^ Math.imul(cell.x, 0x9e3779b1) ^ Math.imul(cell.y, 0x85ebca6b)) | 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/** Ближайшая безопасная от нового прироста бесплатная цель без зависимости от порядка объектов. */
function freePath(
  state: GameState,
  hero: HeroState,
  targets: readonly CellTarget[],
): FoundPath | undefined {
  const scored = targets
    .filter((target) => weeklySafe(state, hero, target.path))
    .map((target) => {
      const hash = targetHash(state, target.cell);
      return { target, hash };
    });
  return scored.toSorted(
    (a, b) =>
      a.target.path.cost - b.target.path.cost ||
      a.hash - b.hash ||
      a.target.cell.x - b.target.cell.x ||
      a.target.cell.y - b.target.cell.y,
  )[0]?.target.path;
}

/** Чужой герой, которого можно победить и достать за три дня: ближайший. */
function huntPath(state: GameState, hero: HeroState): FoundPath | undefined {
  const foes = state.heroes.filter(
    (other) =>
      other.owner !== hero.owner &&
      (canBeat(state, hero, heroStrength(state, other)) || canRisk(state, hero, other)),
  );
  const path = nearest(pathsTo(state, hero, foes))?.path;
  return path !== undefined && path.days <= 3 ? path : undefined;
}

/** Свой город, где накопился большой гарнизон: ближайший. Стоя в своём городе, герой никуда не идёт. */
function refillPath(state: GameState, hero: HeroState): FoundPath | undefined {
  if (townUnder(state, hero) !== undefined) {
    return undefined;
  }
  const need = armyValue(state, hero.army) * REFILL_PERCENT;
  const rich = townsOf(state, hero.owner).filter(
    (town) => armyValue(state, town.garrison) * PERCENT >= need,
  );
  return nearest(pathsTo(state, hero, rich))?.path;
}

/** Куда идти герою; `undefined` — стоять. Порядок — из 42-opponent.md. */
function goalPath(state: GameState, hero: HeroState): FoundPath | undefined {
  if (doomedAtHome(state, hero)) {
    return undefined;
  }
  const defence = defencePath(state, hero);
  if (defence !== null) {
    return defence;
  }
  const urgent = huntPath(state, hero) ?? refillPath(state, hero);
  if (urgent !== undefined) {
    return urgent;
  }
  const free = pathsTo(
    state,
    hero,
    state.objects.filter((object) => isFree(state, hero, object)),
  );
  const attack =
    freePath(state, hero, free) ?? (free.length === 0 ? attackPath(state, hero) : undefined);
  if (attack !== undefined) {
    return attack;
  }
  // За пополнением: в ближайший свой город; в городе — ждать.
  if (townUnder(state, hero) !== undefined) {
    return undefined;
  }
  const home = nearest(pathsTo(state, hero, townsOf(state, hero.owner)))?.path;
  return home !== undefined && weeklySafe(state, hero, home) ? home : undefined;
}

/** Команда герою: пройти сегодняшнюю часть пути к цели. */
function heroCommand(state: GameState, hero: HeroState): Command | undefined {
  const path = goalPath(state, hero);
  const steps = path?.steps.slice(0, path.stepsToday) ?? [];
  if (steps.length === 0) {
    return undefined;
  }
  return accepted(state, { type: "moveHero", player: hero.owner, heroId: hero.id, path: steps });
}

/**
 * Выбор навыка за игрока: всегда первое предложение — повышение взятого навыка,
 * а если его нет — первый из новых (65-hero-skills.md). `undefined` — выбирать нечего.
 */
function skillChoice(state: GameState, player: number): Command | undefined {
  const hero = heroChoosingSkill(state, player);
  const skill = hero?.skillOffer[0];
  return hero === undefined || skill === undefined
    ? undefined
    : { type: "chooseSkill", player, heroId: hero.id, skill };
}

/**
 * Следующая команда на карте за игрока, чей сейчас ход, — кем бы он ни был.
 * Сначала города, потом герой; когда делать нечего — «закончить ход».
 */
export function chooseMapCommand(state: GameState): Command {
  const player = state.currentPlayer;
  const choice = skillChoice(state, player);
  if (choice !== undefined) {
    return choice;
  }
  const hero = state.heroes.find((candidate) => candidate.owner === player);
  const command = townCommand(state) ?? (hero === undefined ? undefined : heroCommand(state, hero));
  return command ?? { type: "endTurn", player };
}

/**
 * Следующая команда компьютера: на карте — если сейчас ход компьютерного игрока, в бою —
 * если ходит отряд охранника или компьютерного игрока. `undefined` — очередь человека
 * или партия окончена. Тот, кто ведёт партию, применяет команду и спрашивает снова.
 */
export function computerCommand(state: GameState): Command | undefined {
  if (state.outcome !== null) {
    return undefined;
  }
  if (state.battle !== null) {
    return guardBattleCommand(state);
  }
  // Навык компьютер выбирает сразу, и в чужой ход: уровень мог прийти за победу в обороне.
  for (const player of state.players) {
    const choice = player.kind === "computer" ? skillChoice(state, player.id) : undefined;
    if (choice !== undefined) {
      return choice;
    }
  }
  const current = state.players.find((player) => player.id === state.currentPlayer);
  return current?.kind === "computer" ? chooseMapCommand(state) : undefined;
}
