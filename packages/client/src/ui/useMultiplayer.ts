import type { MultiplayerGameSync } from "@homamru/data";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createMultiplayerSession } from "../game/sessionMultiplayer.ts";
import type { MultiplayerSession } from "../game/session.ts";
import { MultiplayerConnection } from "../network/connection.ts";
import type { MultiplayerSnapshot } from "../network/connection.ts";

interface ActiveSession {
  readonly roomCode: string;
  readonly seat: 0 | 1;
  readonly session: MultiplayerSession;
  revision: number;
}

interface SessionReference {
  readonly roomCode: string;
  readonly seat: 0 | 1;
  readonly session: MultiplayerSession;
}

export interface MultiplayerClient {
  readonly connection: MultiplayerConnection;
  readonly snapshot: MultiplayerSnapshot;
  readonly session: MultiplayerSession | null;
}

/** Подключение и авторитетная сетевая партия; одиночная сессия остаётся независимой. */
export function useMultiplayer(): MultiplayerClient {
  const connection = useMemo(() => new MultiplayerConnection(), []);
  const snapshot = useSyncExternalStore(
    connection.subscribe,
    connection.getSnapshot,
    connection.getSnapshot,
  );
  const activeRef = useRef<ActiveSession | null>(null);
  const [active, setActive] = useState<SessionReference | null>(null);

  useEffect(() => {
    function receive(game: MultiplayerGameSync | null, rejectedRequestId?: string): void {
      const current = connection.getSnapshot();
      const room = current.room;
      const seat = current.seat;
      let record = activeRef.current;
      if (
        record !== null &&
        (room === null || record.roomCode !== room.code || record.seat !== seat)
      ) {
        record = null;
        activeRef.current = null;
        setActive(null);
      }
      if (rejectedRequestId !== undefined) record?.session.rejectCommand(rejectedRequestId);
      if (game === null || room === null || seat === null) return;
      if (record === null) {
        const session = createMultiplayerSession(game.state, {
          seat,
          submitCommand: (command) => connection.submitCommand(command),
          battleReady: () => connection.battleReady(),
        });
        record = { roomCode: room.code, seat, session, revision: -1 };
        activeRef.current = record;
        setActive({ roomCode: room.code, seat, session });
      }
      if (game.revision > record.revision) {
        record.session.applyServerUpdate(game);
        record.revision = game.revision;
      }
      if (rejectedRequestId !== undefined) record.session.rejectCommand(rejectedRequestId);
    }

    return connection.subscribeGame(receive);
  }, [connection]);

  const session =
    active !== null && active.roomCode === snapshot.room?.code && active.seat === snapshot.seat
      ? active.session
      : null;
  return { connection, snapshot, session };
}
