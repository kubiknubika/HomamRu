/** Прогноз подкрепления противника и угрозы после движения героя. */
import { armyValue } from "./army.ts";
import { applyCommand } from "./commands.ts";
import { movementFor } from "./heroIds.ts";
import { townsOf } from "./opponentTown.ts";
import { findOpponentPath } from "./pathfinding.ts";
import { nextPlayerAfter } from "./players.ts";
import { calendarOf } from "./time.ts";
import { startTownDay } from "./town.ts";
import type { PathResult } from "./pathfinding.ts";
import type { GameState, HeroState, TownState } from "./types.ts";

const PERCENT = 100;

/** Свой город, в котором стоит герой. */
export function townUnder(state: GameState, hero: HeroState): TownState | undefined {
  return townsOf(state, hero.owner).find((town) => town.x === hero.x && town.y === hero.y);
}

/** Сила героя вместе с гарнизоном своего города. */
export function heroStrength(state: GameState, hero: HeroState): number {
  const garrison = townUnder(state, hero)?.garrison ?? [];
  return armyValue(state, [...hero.army, ...garrison]);
}

/** Верхняя оценка найма: не учитывает ограничение отрядов и другие будущие расходы. */
function affordableStock(state: GameState, town: TownState): number {
  const gold = state.players[town.owner]?.resources.gold ?? 0;
  return Math.min(armyValue(state, town.available), gold);
}

/** Не остаётся ли герой после движения под новым ударом в начале следующей недели. */
export function weeklySafe(
  state: GameState,
  hero: HeroState,
  path: Extract<PathResult, { found: true }>,
): boolean {
  const enemies = state.heroes.filter(
    (enemy) => enemy.owner < hero.owner && townUnder(state, enemy) !== undefined,
  );
  if (calendarOf(state.day).weekday !== 7 || enemies.length === 0) {
    return true;
  }
  const steps = path.steps.slice(0, path.stepsToday);
  if (steps.length === 0) {
    return true;
  }
  const move = applyCommand(state, {
    type: "moveHero",
    player: hero.owner,
    heroId: hero.id,
    path: steps,
  });
  // Прогноз только для передвижения без боя; реальное состояние не меняется.
  if (!move.ok || move.state.battle !== null) {
    return true;
  }
  const after = move.state;
  const moved = after.heroes.find((candidate) => candidate.id === hero.id);
  if (moved === undefined) {
    return true;
  }
  const future = startTownDay(after, true, []);
  const mine = heroStrength(after, moved);
  return !enemies.some((enemy) => {
    const currentTown = townUnder(after, enemy);
    const nextTown = townUnder(future, enemy);
    if (currentTown === undefined || nextTown === undefined) {
      return false;
    }
    const strength = heroStrength(after, enemy);
    const current = strength + affordableStock(after, currentTown);
    const next = strength + affordableStock(future, nextTown);
    const required = mine * state.opponent.advantagePercent;
    // Правило касается только новой угрозы от прироста, а не любого сильного врага.
    if (current * PERCENT >= required || next * PERCENT < required) {
      return false;
    }
    const projected = {
      ...future,
      heroes: future.heroes.map((candidate) =>
        candidate.id === enemy.id
          ? { ...candidate, movement: movementFor(candidate.skills) }
          : candidate,
      ),
    };
    const enemyPath = findOpponentPath(projected, enemy.id, moved);
    return enemyPath.found && enemyPath.days === 1;
  });
}

/** Новая угроза из-за доступного найма перед следующим ходом после боя с охраной. */
export function recruitSafeGuard(
  state: GameState,
  hero: HeroState,
  path: Extract<PathResult, { found: true }>,
): boolean {
  const next = nextPlayerAfter(state, hero.owner);
  const enemy = state.heroes.find((candidate) => candidate.owner === next);
  if (enemy === undefined || townUnder(state, enemy) === undefined) {
    return true;
  }
  const steps = path.steps.slice(0, path.stepsToday);
  if (steps.length === 0) {
    return true;
  }
  const move = applyCommand(state, {
    type: "moveHero",
    player: hero.owner,
    heroId: hero.id,
    path: steps,
  });
  if (!move.ok) {
    return true;
  }
  const guardId = move.state.battle?.guardId;
  if (guardId === null || guardId === undefined) {
    return true;
  }
  const after = move.state;
  const moved = after.heroes.find((candidate) => candidate.id === hero.id);
  const town = townUnder(after, enemy);
  if (moved === undefined || town === undefined) {
    return true;
  }
  const required = heroStrength(after, moved) * state.opponent.advantagePercent;
  const current = heroStrength(after, enemy);
  const future = current + affordableStock(after, town);
  // Уже существующая угроза этим отдельным правилом не рассматривается.
  if (current * PERCENT >= required || future * PERCENT < required) {
    return true;
  }
  // После предполагаемой победы герой остаётся на месте боя, охранник не мешает пути.
  const projected = { ...after, objects: after.objects.filter((object) => object.id !== guardId) };
  const enemyPath = findOpponentPath(projected, enemy.id, moved);
  return !enemyPath.found || enemyPath.days !== 1;
}
