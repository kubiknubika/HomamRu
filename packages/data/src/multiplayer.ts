import type { BattleEvent, BattleState, Command, GameEvent, GameState } from "@homamru/core";
import { z } from "zod";
import { commandSchema } from "./commandSchemas.ts";

const nameSchema = z.string().trim().min(1).max(24);
const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJ-NP-Z2-9]{6}$/);
const requestIdSchema = z.string().uuid();

/** Сообщения от клиента; сервер повторно проверяет право на место и текущий ход. */
export const multiplayerRequestSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("createRoom"), name: nameSchema }),
  z.strictObject({ type: z.literal("joinRoom"), code: roomCodeSchema, name: nameSchema }),
  z.strictObject({
    type: z.literal("resumeRoom"),
    code: roomCodeSchema,
    token: z.string().min(32).max(128),
  }),
  z.strictObject({ type: z.literal("startGame") }),
  z.strictObject({
    type: z.literal("submitCommand"),
    requestId: requestIdSchema,
    command: commandSchema,
  }),
  z.strictObject({ type: z.literal("battleReady") }),
  z.strictObject({ type: z.literal("ping") }),
]);

export type MultiplayerRequest =
  | { readonly type: "createRoom"; readonly name: string }
  | { readonly type: "joinRoom"; readonly code: string; readonly name: string }
  | { readonly type: "resumeRoom"; readonly code: string; readonly token: string }
  | { readonly type: "startGame" }
  | { readonly type: "submitCommand"; readonly requestId: string; readonly command: Command }
  | { readonly type: "battleReady" }
  | { readonly type: "ping" };

export interface MultiplayerSeatView {
  readonly seat: 0 | 1;
  readonly name: string | null;
  readonly connected: boolean;
}

export interface MultiplayerRoomView {
  readonly code: string;
  readonly status: "waiting" | "playing";
  readonly seats: readonly [MultiplayerSeatView, MultiplayerSeatView];
  readonly revision: number;
}

/** Снимок партии для одного участника; это не полное серверное состояние. */
export interface MultiplayerGameSync {
  readonly revision: number;
  readonly state: GameState;
  readonly events: readonly GameEvent[];
  /** Поле боя также есть в `state`; отдельно передаётся финальное состояние уже закрытого боя. */
  readonly battleState: BattleState | null;
  /** Выстрелы башен/катапульты до первого действия нового боя. */
  readonly opening: readonly BattleEvent[];
  readonly battleParticipants: readonly (0 | 1)[];
  /** True while a battle blocks the map, including for clients that cannot see its details. */
  readonly battleActive: boolean;
  readonly requestId?: string;
}

export type MultiplayerServerMessage =
  | { readonly type: "hello" }
  | {
      readonly type: "room";
      readonly room: MultiplayerRoomView;
      readonly seat: 0 | 1;
      readonly token?: string;
    }
  | { readonly type: "game"; readonly game: MultiplayerGameSync }
  | {
      readonly type: "error";
      readonly code: string;
      readonly message: string;
      readonly requestId?: string;
      readonly game?: MultiplayerGameSync;
    }
  | { readonly type: "pong" };
