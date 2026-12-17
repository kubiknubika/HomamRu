import { applyBattleCommand, applyCommand, guardBattleCommand } from "@homamru/core";
import type { BattleCommand, BattleState, Command, GameEvent, GameState } from "@homamru/core";

export function isBattleCommand(command: Command): command is BattleCommand {
  return command.type.startsWith("battle");
}

export function sideForPlayer(state: GameState, player: number): 0 | 1 | null {
  const battle = state.battle;
  if (battle === null) return null;
  const ownerOf = (heroId: string | null): number | undefined =>
    state.heroes.find((hero) => hero.id === heroId)?.owner;
  if (ownerOf(battle.heroId) === player) return 0;
  const town = state.objects.find((object) => object.id === battle.townId);
  const defender = ownerOf(battle.defenderHeroId) ?? (town?.type === "town" ? town.owner : null);
  return defender === player ? 1 : null;
}

export function participantsOf(state: GameState): readonly (0 | 1)[] {
  return state.battle === null
    ? []
    : ([0, 1] as const).filter((seat) => sideForPlayer(state, seat) !== null);
}

export function terminalBattleState(
  before: GameState,
  command: Command,
  state: GameState,
): BattleState | null {
  if (state.battle !== null) return state.battle.state;
  if (!isBattleCommand(command) || before.battle === null) return null;
  const result = applyBattleCommand(before.battle.state, command);
  return result.ok ? result.state : null;
}

export function playGuardTurns(initial: GameState): {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
  readonly battleState: BattleState | null;
  readonly commands: readonly BattleCommand[];
} {
  let state = initial;
  let battleState = state.battle?.state ?? null;
  const events: GameEvent[] = [];
  const commands: BattleCommand[] = [];
  while (state.battle !== null) {
    const command = guardBattleCommand(state);
    if (command === undefined) break;
    const before = state;
    const battle = before.battle?.state;
    const battleResult = battle === undefined ? null : applyBattleCommand(battle, command);
    const result = applyCommand(before, command);
    if (!result.ok) {
      throw new Error(`Команда охранника ${command.type} отклонена: ${result.code}`);
    }
    state = result.state;
    events.push(...result.events);
    commands.push(command);
    battleState =
      battleResult?.ok === true ? battleResult.state : (state.battle?.state ?? battleState);
  }
  return { state, events, battleState, commands };
}
