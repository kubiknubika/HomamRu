import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { BattleEvent, BattleState, Command, GameEvent, GameState } from "@homamru/core";
import { createOnlineGame } from "./content.ts";
import {
  isBattleCommand,
  participantsOf,
  playGuardTurns,
  sideForPlayer,
  terminalBattleState,
} from "./battleControl.ts";
import { applyCommand } from "@homamru/core";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_LENGTH = 6;
const MAX_ROOMS = 50;
const INITIAL_SEED_LIMIT = 2_000_000_000;

interface SeatRecord {
  readonly tokenHash: string;
  readonly name: string;
}

export interface PersistedRoom {
  readonly code: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly revision: number;
  readonly seats: readonly [SeatRecord | null, SeatRecord | null];
  readonly state: GameState | null;
}

interface RoomRecord {
  code: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
  seats: [SeatRecord | null, SeatRecord | null];
  state: GameState | null;
}

export interface RoomGrant {
  readonly code: string;
  readonly seat: 0 | 1;
  readonly token?: string;
  readonly room: PersistedRoom;
}

export interface GameUpdate {
  readonly state: GameState;
  readonly revision: number;
  readonly events: readonly GameEvent[];
  readonly battleState: BattleState | null;
  readonly opening: readonly BattleEvent[];
  readonly battleParticipants: readonly (0 | 1)[];
  readonly requestId?: string;
  readonly beforeState?: GameState;
}

export class RoomError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "RoomError";
    this.code = code;
  }
}

export interface RoomServiceOptions {
  readonly rooms?: readonly PersistedRoom[];
  readonly now?: () => number;
  readonly createGame?: () => GameState;
  readonly makeCode?: () => string;
  readonly makeToken?: () => string;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function defaultCode(): string {
  return [...randomBytes(ROOM_CODE_LENGTH)].map((byte) => ROOM_ALPHABET[byte & 31]).join("");
}

export class RoomService {
  private readonly rooms = new Map<string, RoomRecord>();
  private readonly now: () => number;
  private readonly makeCode: () => string;
  private readonly makeToken: () => string;
  private readonly createGame: () => GameState;

  constructor(options: RoomServiceOptions = {}) {
    this.now = options.now ?? Date.now;
    this.makeCode = options.makeCode ?? defaultCode;
    this.makeToken = options.makeToken ?? (() => randomBytes(32).toString("base64url"));
    this.createGame =
      options.createGame ?? (() => createOnlineGame(randomInt(1, INITIAL_SEED_LIMIT)));
    for (const room of options.rooms ?? []) {
      this.rooms.set(room.code, {
        ...room,
        seats: [room.seats[0], room.seats[1]],
      });
    }
  }

  createRoom(name: string): RoomGrant {
    if (this.rooms.size >= MAX_ROOMS) {
      throw new RoomError("SERVER_FULL", "Сейчас нет свободного места для новой комнаты.");
    }
    let code = "";
    for (let attempt = 0; attempt < 8; attempt += 1) {
      code = this.makeCode();
      if (!this.rooms.has(code)) break;
      code = "";
    }
    if (code === "") {
      throw new RoomError(
        "ROOM_CODE_UNAVAILABLE",
        "Не удалось выдать код комнаты. Попробуйте ещё раз.",
      );
    }
    const token = this.makeToken();
    const now = this.now();
    const room: RoomRecord = {
      code,
      createdAt: now,
      updatedAt: now,
      revision: 0,
      seats: [{ tokenHash: hashToken(token), name }, null],
      state: null,
    };
    this.rooms.set(code, room);
    return { code, seat: 0, token, room: this.persisted(room) };
  }

  joinRoom(code: string, name: string): RoomGrant {
    const room = this.requireRoom(code);
    if (room.state !== null || room.seats[1] !== null) {
      throw new RoomError("ROOM_FULL", "В этой комнате уже началась партия или заняты оба места.");
    }
    const token = this.makeToken();
    room.seats[1] = { tokenHash: hashToken(token), name };
    room.updatedAt = this.now();
    return { code: room.code, seat: 1, token, room: this.persisted(room) };
  }

  resumeRoom(code: string, token: string): RoomGrant {
    const room = this.requireRoom(code);
    const candidate = Buffer.from(hashToken(token), "hex");
    const seat = room.seats.findIndex((entry) => {
      if (entry === null) return false;
      const stored = Buffer.from(entry.tokenHash, "hex");
      return stored.length === candidate.length && timingSafeEqual(stored, candidate);
    });
    if (seat < 0) {
      throw new RoomError("BAD_TOKEN", "Не удалось восстановить место в комнате.");
    }
    return { code: room.code, seat: seat as 0 | 1, room: this.persisted(room) };
  }

  startGame(code: string, seat: 0 | 1, connectedSeats: ReadonlySet<0 | 1>): GameUpdate {
    const room = this.requireRoom(code);
    if (seat !== 0)
      throw new RoomError("HOST_ONLY", "Начать партию может только создатель комнаты.");
    if (room.state !== null) throw new RoomError("ALREADY_STARTED", "Партия уже началась.");
    if (room.seats[1] === null || !connectedSeats.has(0) || !connectedSeats.has(1)) {
      throw new RoomError("WAITING_FOR_PLAYER", "Подождите, пока второй игрок подключится.");
    }
    room.state = this.createGame();
    room.revision = 0;
    room.updatedAt = this.now();
    return {
      state: room.state,
      revision: room.revision,
      events: [],
      battleState: room.state.battle?.state ?? null,
      opening: [],
      battleParticipants: participantsOf(room.state),
    };
  }

  submitCommand(code: string, seat: 0 | 1, command: Command, requestId: string): GameUpdate {
    const room = this.requirePlayingRoom(code);
    const state = room.state;
    if (isBattleCommand(command)) {
      const side = sideForPlayer(state, seat);
      if (side === null || command.side !== side) {
        throw new RoomError(
          "NOT_YOUR_BATTLE",
          "В этом бою нельзя действовать за выбранную сторону.",
        );
      }
    } else {
      if (command.player !== seat) {
        throw new RoomError("WRONG_SEAT", "Команда отправлена не с места этого игрока.");
      }
      if (command.type !== "chooseSkill" && state.currentPlayer !== seat) {
        throw new RoomError("NOT_YOUR_TURN", `Сейчас ход игрока ${state.currentPlayer + 1}.`);
      }
    }

    const result = applyCommand(state, command);
    if (!result.ok) throw new RoomError(result.code, result.message);

    const initialBattle = state.battle;
    let next = result.state;
    const events: GameEvent[] = [...result.events];
    let battleState = terminalBattleState(state, command, next);
    const opening =
      initialBattle === null && next.battle !== null
        ? result.events.flatMap((event) => (event.type === "battle" ? [event.event] : []))
        : [];

    if (next.battle !== null && isBattleCommand(command)) {
      const ai = playGuardTurns(next);
      next = ai.state;
      events.push(...ai.events);
      battleState = ai.battleState ?? next.battle?.state ?? battleState;
    }

    room.state = next;
    room.revision += 1;
    room.updatedAt = this.now();
    return {
      state: next,
      revision: room.revision,
      events,
      battleState: next.battle?.state ?? battleState,
      opening,
      battleParticipants: participantsOf(initialBattle === null ? next : state),
      requestId,
      beforeState: state,
    };
  }

  resolveGuardTurns(code: string, seat: 0 | 1): GameUpdate | null {
    const room = this.requirePlayingRoom(code);
    const state = room.state;
    if (state.battle === null || sideForPlayer(state, seat) === null) return null;
    const ai = playGuardTurns(state);
    if (ai.commands.length === 0) return null;
    room.state = ai.state;
    room.revision += 1;
    room.updatedAt = this.now();
    return {
      state: ai.state,
      revision: room.revision,
      events: ai.events,
      battleState: ai.state.battle?.state ?? ai.battleState,
      opening: [],
      battleParticipants: participantsOf(state),
      beforeState: state,
    };
  }

  room(code: string): PersistedRoom {
    return this.persisted(this.requireRoom(code));
  }

  gameSnapshot(code: string): GameUpdate | null {
    const room = this.requireRoom(code);
    if (room.state === null) return null;
    return {
      state: room.state,
      revision: room.revision,
      events: [],
      battleState: room.state.battle?.state ?? null,
      opening: [],
      battleParticipants: participantsOf(room.state),
      beforeState: room.state,
    };
  }

  roomsForPersistence(): PersistedRoom[] {
    return [...this.rooms.values()].map((room) => this.persisted(room));
  }

  private requireRoom(code: string): RoomRecord {
    const room = this.rooms.get(code.toUpperCase());
    if (room === undefined) throw new RoomError("ROOM_NOT_FOUND", "Комната не найдена.");
    return room;
  }

  private requirePlayingRoom(code: string): RoomRecord & { state: GameState } {
    const room = this.requireRoom(code);
    if (room.state === null) throw new RoomError("GAME_NOT_STARTED", "Партия ещё не началась.");
    return room as RoomRecord & { state: GameState };
  }

  private persisted(room: RoomRecord): PersistedRoom {
    return {
      code: room.code,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      revision: room.revision,
      seats: [room.seats[0], room.seats[1]],
      state: room.state,
    };
  }
}
