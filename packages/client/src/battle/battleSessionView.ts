import {
  activeStackOf,
  attackCells,
  canShoot,
  commandingSide,
  commanderOf,
  damageRange,
} from "@homamru/core";
import type { BattleState, StackState } from "@homamru/core";
import type { BattleSelection, BattleSnapshot } from "./battleSessionTypes.ts";

/** The stack this player's side can currently control. */
export function selectEnemy(
  state: BattleState,
  me: StackState,
  enemy: StackState,
): BattleSelection | null {
  if (canShoot(state, me)) {
    return { kind: "shoot", targetId: enemy.id, damage: damageRange(state, me, enemy, "shot") };
  }
  const cells = attackCells(state, me, enemy);
  if (cells.length === 0) return null;
  const from = cells.length === 1 ? (cells[0] ?? null) : null;
  return {
    kind: "attack",
    targetId: enemy.id,
    cells,
    from,
    damage: damageRange(state, me, enemy, "melee"),
  };
}

export function playerStack(snapshot: BattleSnapshot): StackState | undefined {
  const active = activeStackOf(snapshot.state);
  return snapshot.locked || commandingSide(snapshot.state) !== snapshot.playerSide
    ? undefined
    : active;
}

/** Enemy stacks this player can currently shoot or attack. */
export function attackableTargets(snapshot: BattleSnapshot): StackState[] {
  const me = playerStack(snapshot);
  if (me === undefined) return [];
  const { state } = snapshot;
  const enemies = state.stacks.filter(
    (stack) => stack.count > 0 && commanderOf(stack) !== snapshot.playerSide,
  );
  return canShoot(state, me)
    ? enemies
    : enemies.filter((enemy) => attackCells(state, me, enemy).length > 0);
}
