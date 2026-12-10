import type { SaveBody } from "@homamru/data";
import { dumpSource } from "../diagnostics/dump.ts";
import { GAME_VERSION } from "../diagnostics/version.ts";
import { mapIndexOf, startGame } from "../game/maps.ts";
import { createSession } from "../game/session.ts";
import type { Session } from "../game/session.ts";
import type { Saver } from "../save/saver.ts";

export interface Playing {
  readonly kind: "playing";
  readonly session: Session;
  readonly mapIndex: number;
}

/** Продолжает партию из сохранения; каждая принятая команда сразу записывается. */
export function begin(saver: Saver, start: SaveBody): Playing {
  let save = start;
  dumpSource.save = save;
  dumpSource.rawSaves = [];
  const session = createSession(start.state, (command, state) => {
    save = { ...save, commands: [...save.commands, command], state };
    dumpSource.save = save;
    saver.save(save);
  });
  return { kind: "playing", session, mapIndex: mapIndexOf(start.state.map.id) };
}

/** Начинает новую партию и сразу записывает её поверх прежней. */
export function beginNew(saver: Saver, mapIndex: number): Playing {
  const state = startGame(mapIndex);
  const save: SaveBody = { gameVersion: GAME_VERSION, initial: state, commands: [], state };
  saver.save(save, true);
  return begin(saver, save);
}
