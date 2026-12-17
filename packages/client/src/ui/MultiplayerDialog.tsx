import { MultiplayerLobby } from "./MultiplayerLobby.tsx";
import type { MultiplayerConnection, MultiplayerSnapshot } from "../network/connection.ts";

export function MultiplayerDialog({
  connection,
  snapshot,
  open,
  onClose,
}: {
  readonly connection: MultiplayerConnection;
  readonly snapshot: MultiplayerSnapshot;
  readonly open: boolean;
  readonly onClose: () => void;
}) {
  return open ? (
    <MultiplayerLobby connection={connection} snapshot={snapshot} onClose={onClose} />
  ) : null;
}
