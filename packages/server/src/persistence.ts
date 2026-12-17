import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import type { GameState } from "@homamru/core";
import type { PersistedRoom } from "./rooms.ts";
import type { RoomService } from "./rooms.ts";

const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;
const seatSchema = z
  .strictObject({
    tokenHash: z.string().regex(/^[0-9a-f]{64}$/),
    name: z.string().min(1).max(24),
  })
  .nullable();
const persistedRoomSchema = z.strictObject({
  code: z.string().regex(ROOM_CODE_PATTERN),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
  revision: z.number().int().min(0),
  seats: z.tuple([seatSchema, seatSchema]),
  state: z.unknown(),
});

export interface RoomPersistence {
  save(): void;
  wait(): Promise<void>;
}

function isGameState(value: unknown): value is GameState {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.version === "number" &&
    typeof candidate.currentPlayer === "number" &&
    Array.isArray(candidate.players) &&
    Array.isArray(candidate.heroes) &&
    Array.isArray(candidate.objects) &&
    typeof candidate.map === "object" &&
    candidate.map !== null
  );
}

export async function loadRooms(path: string): Promise<PersistedRoom[]> {
  try {
    const text = await readFile(path, "utf8");
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) throw new Error("Room file must contain an array.");
    const rooms: PersistedRoom[] = [];
    for (const value of parsed) {
      const candidate = persistedRoomSchema.safeParse(value);
      if (!candidate.success) continue;
      const state = candidate.data.state;
      if (state !== null && !isGameState(state)) continue;
      rooms.push({ ...candidate.data, state: state === null ? null : (state as GameState) });
    }
    return rooms;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export function createRoomPersistence(service: RoomService, path: string): RoomPersistence {
  let queue = Promise.resolve();
  return {
    save: () => {
      const snapshot = JSON.stringify(service.roomsForPersistence());
      queue = queue
        .then(async () => {
          await mkdir(dirname(path), { recursive: true });
          const temporary = `${path}.tmp`;
          await writeFile(temporary, snapshot, { encoding: "utf8", mode: 0o600 });
          await rename(temporary, path);
        })
        .catch((error: unknown) => {
          process.stderr.write(`Не удалось сохранить сетевые комнаты: ${String(error)}\n`);
        });
    },
    wait: () => queue,
  };
}
