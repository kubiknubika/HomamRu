import type { SaveStorage } from "./saveStorage.ts";

/** Пробует обе копии независимо, не принимая отказ за отсутствие сохранения. */
export async function readSaveCopies(storage: SaveStorage): Promise<{
  copies: [string | null, string | null];
  readable: boolean;
}> {
  const copies: [string | null, string | null] = [null, null];
  let readable = true;
  for (const slot of [0, 1] as const) {
    try {
      copies[slot] = await storage.read(slot);
    } catch {
      readable = false;
    }
  }
  return { copies, readable };
}
