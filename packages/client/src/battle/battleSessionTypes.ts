/** Public snapshots and interfaces shared by the battle controller and its UI. */
import type { BattleCommand, BattleEvent, BattleState, Cell } from "@homamru/core";
import type { SpellSelection } from "./battleCasting.ts";

export type BattleSide = 0 | 1;

interface DamageRange {
  readonly min: number;
  readonly max: number;
}

export type BattleSelection =
  | { readonly kind: "move"; readonly cell: Cell }
  | SpellSelection
  | { readonly kind: "shoot"; readonly targetId: string; readonly damage: DamageRange }
  | {
      readonly kind: "attack";
      readonly targetId: string;
      readonly cells: readonly Cell[];
      readonly from: Cell | null;
      readonly damage: DamageRange;
    };

export interface BattleSnapshot {
  readonly state: BattleState;
  readonly selection: BattleSelection | null;
  readonly locked: boolean;
  readonly log: string;
  readonly history: readonly string[];
  readonly inspected: string | null;
  readonly note: string | null;
  readonly playerSide: BattleSide;
}

export const HISTORY_LENGTH = 20;

export type BattleListener = (
  snapshot: BattleSnapshot,
  events: readonly BattleEvent[],
  route: readonly Cell[],
) => void;

export interface RemoteBattleControl {
  readonly submitCommand: (command: BattleCommand) => boolean;
  readonly battleReady: () => boolean;
}

export interface BattleSession {
  getSnapshot(): BattleSnapshot;
  subscribe(listener: BattleListener): () => void;
  applyServerUpdate?(
    state: BattleState,
    events: readonly BattleEvent[],
    route?: readonly Cell[],
  ): void;
  tapCell(cell: Cell): void;
  inspectCell(cell: Cell): void;
  chooseSpell(spell: string): void;
  cancel(): void;
  confirmCast(): void;
  wait(): void;
  defend(): void;
  flee(): void;
  animationDone(): void;
}
