import type { GameState } from "@homamru/core";
import { createSessionWithControl } from "./session.ts";
import type { MultiplayerSession } from "./sessionTypes.ts";
import type { MultiplayerSessionControl } from "../network/sessionSync.ts";

export function createMultiplayerSession(
  initial: GameState,
  control: MultiplayerSessionControl,
): MultiplayerSession {
  return createSessionWithControl(initial, undefined, control) as MultiplayerSession;
}
