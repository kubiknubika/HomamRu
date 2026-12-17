import { useState } from "react";
import {
  MultiplayerConnection,
  rememberedRoomCode,
  savedMultiplayerUrl,
} from "../network/connection.ts";
import type { MultiplayerSnapshot } from "../network/connection.ts";
import type { MultiplayerSession } from "../game/session.ts";
import { Dialog } from "./Dialog.tsx";

interface MultiplayerLobbyProps {
  readonly connection: MultiplayerConnection;
  readonly snapshot: MultiplayerSnapshot;
  readonly onClose: () => void;
}

function LobbyButton({
  children,
  disabled = false,
  onClick,
  type = "button",
}: {
  readonly children: string;
  readonly disabled?: boolean;
  readonly onClick?: () => void;
  readonly type?: "button" | "submit";
}) {
  return (
    <button
      className="dialog-button multiplayer-button"
      type={type}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function AddressFields({
  name,
  serverUrl,
  setName,
  setServerUrl,
}: {
  readonly name: string;
  readonly serverUrl: string;
  readonly setName: (value: string) => void;
  readonly setServerUrl: (value: string) => void;
}) {
  return (
    <>
      <label className="multiplayer-field">
        <span>Ваше имя</span>
        <input
          value={name}
          maxLength={24}
          autoComplete="nickname"
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="multiplayer-field">
        <span>Адрес сервера</span>
        <input
          value={serverUrl}
          maxLength={240}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="например, http://192.168.1.10:8787"
          onChange={(event) => setServerUrl(event.target.value)}
        />
      </label>
      <div className="multiplayer-help">
        Подключитесь к одному серверу. В ZeroTier укажите его приватный IP; для доступа через
        интернет используйте HTTPS/WSS-адрес.
      </div>
    </>
  );
}

function RoomPanel({
  connection,
  snapshot,
  onCopy,
  copied,
}: {
  readonly connection: MultiplayerConnection;
  readonly snapshot: MultiplayerSnapshot;
  readonly onCopy: () => void;
  readonly copied: boolean;
}) {
  const room = snapshot.room;
  const seat = snapshot.seat;
  if (room === null || seat === null) return null;
  const allConnected = room.seats.every((player) => player.connected && player.name !== null);
  const opponent = room.seats[seat === 0 ? 1 : 0];
  return (
    <div className="multiplayer-room">
      <div className="multiplayer-room-code">
        <span>Код приглашения</span>
        <strong>{room.code}</strong>
        <button className="multiplayer-copy" type="button" onClick={onCopy}>
          {copied ? "Скопировано" : "Копировать код"}
        </button>
      </div>
      <div className="multiplayer-seats">
        {room.seats.map((player) => (
          <div className="multiplayer-seat" key={player.seat}>
            <span>
              Игрок {player.seat + 1}
              {player.seat === seat ? " · вы" : ""}
            </span>
            <b>{player.name ?? "Ожидание игрока"}</b>
            <small>{player.connected ? "В сети" : "Отключён · ждём переподключения"}</small>
          </div>
        ))}
      </div>
      {room.status === "waiting" ? (
        <>
          <div className="multiplayer-help">
            {seat === 0
              ? "Отправьте код второму игроку. Партия начнётся только после подключения обоих."
              : "Вы подключились. Ожидайте, пока создатель комнаты начнёт партию."}
          </div>
          {seat === 0 && (
            <LobbyButton
              disabled={!allConnected || snapshot.status !== "connected"}
              onClick={() => {
                connection.clearError();
                connection.startGame();
              }}
            >
              Начать партию
            </LobbyButton>
          )}
        </>
      ) : (
        <div className="multiplayer-help" role="status">
          {snapshot.status === "connected"
            ? `Партия идёт${opponent?.connected === false ? ". Ждём переподключения соперника — ходы не пропускаются автоматически." : "."}`
            : "Связь восстанавливается. Состояние партии сохранено на сервере."}
        </div>
      )}
      {snapshot.status === "connected" && (
        <LobbyButton onClick={() => connection.disconnect()}>
          Отключиться · место останется сохранено
        </LobbyButton>
      )}
      {snapshot.status === "closed" && (
        <LobbyButton onClick={() => connection.resumeRoom(savedMultiplayerUrl())}>
          Переподключиться к сохранённому месту
        </LobbyButton>
      )}
    </div>
  );
}

export function MultiplayerLobby({ connection, snapshot, onClose }: MultiplayerLobbyProps) {
  const [name, setName] = useState("Игрок");
  const [serverUrl, setServerUrl] = useState(savedMultiplayerUrl);
  const [code, setCode] = useState(rememberedRoomCode() ?? "");
  const [copied, setCopied] = useState(false);
  const room = snapshot.room;
  const savedCode = rememberedRoomCode();
  const busy = snapshot.status === "connecting" || snapshot.status === "reconnecting";

  async function copyCode(): Promise<void> {
    if (room === null) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Dialog title="Сетевая игра" className="multiplayer-dialog" modal>
      {room === null ? (
        <>
          <AddressFields
            name={name}
            serverUrl={serverUrl}
            setName={setName}
            setServerUrl={setServerUrl}
          />
          <form
            className="multiplayer-join"
            onSubmit={(event) => {
              event.preventDefault();
              connection.clearError();
              connection.joinRoom(serverUrl, code, name);
            }}
          >
            <label className="multiplayer-field">
              <span>Код комнаты</span>
              <input
                value={code}
                maxLength={6}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
              />
            </label>
            <div className="multiplayer-actions">
              <LobbyButton
                type="submit"
                disabled={busy || name.trim().length === 0 || code.trim().length !== 6}
              >
                Войти по коду
              </LobbyButton>
              <LobbyButton
                disabled={busy || name.trim().length === 0}
                onClick={() => {
                  connection.clearError();
                  connection.createRoom(serverUrl, name);
                }}
              >
                Создать комнату
              </LobbyButton>
            </div>
          </form>
          {savedCode !== null && (
            <div className="multiplayer-resume">
              <span>На этом устройстве сохранено место в комнате {savedCode}.</span>
              <LobbyButton
                disabled={busy}
                onClick={() => {
                  connection.clearError();
                  connection.resumeRoom(serverUrl);
                }}
              >
                Переподключиться
              </LobbyButton>
            </div>
          )}
        </>
      ) : (
        <RoomPanel
          connection={connection}
          snapshot={snapshot}
          onCopy={() => void copyCode()}
          copied={copied}
        />
      )}
      {busy && (
        <div className="multiplayer-help" role="status">
          {snapshot.status === "reconnecting" ? "Переподключаемся…" : "Подключаемся…"}
        </div>
      )}
      {snapshot.error !== null && (
        <div className="multiplayer-error" role="alert">
          {snapshot.error}
        </div>
      )}
      <div className="multiplayer-footer">
        <LobbyButton onClick={onClose}>Закрыть</LobbyButton>
      </div>
    </Dialog>
  );
}

export function MultiplayerStatus({
  snapshot,
  session,
}: {
  readonly snapshot: MultiplayerSnapshot;
  readonly session: MultiplayerSession | null;
}) {
  const room = snapshot.room;
  const seat = snapshot.seat;
  const waitingForBattle = session?.getSnapshot().multiplayer?.waitingForBattle === true;
  let text: string | null = null;
  if (room?.status === "playing" && snapshot.status === "reconnecting") {
    text = "Связь потеряна. Переподключаемся; состояние и очередь ходов сохранены.";
  } else if (room?.status === "playing" && snapshot.status === "closed") {
    text = "Связь закрыта. Партия сохранена — переподключитесь, чтобы продолжить.";
  } else if (room?.status === "playing" && seat !== null) {
    const opponent = room.seats[seat === 0 ? 1 : 0];
    if (opponent?.connected === false) {
      text = "Соперник отключился. Ждём переподключения; его ход не передаётся автоматически.";
    } else if (waitingForBattle) {
      text = "Соперник ведёт бой. Карта приостановлена до его завершения.";
    }
  }
  return text === null ? null : (
    <div className="hud multiplayer-status" role="status">
      {text}
    </div>
  );
}
