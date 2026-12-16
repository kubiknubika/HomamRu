import { TEST_ARMY, CONTENT } from "@homamru/core/testkit";
import { createGame } from "@homamru/core";
import type { SaveBody, SaveSlot } from "@homamru/data";
import type { SaveStorage } from "./saveStorage.ts";

export const DEFAULTS = { ...CONTENT, heroArmy: TEST_ARMY };

export function bodyOnDay(day: number): SaveBody {
  const created = createGame(
    {
      id: "t",
      name: "Проверочная",
      terrain: Array.from({ length: 8 }, () => "........"),
      players: [{ hero: { x: 1, y: 1, army: TEST_ARMY } }],
    },
    1,
    CONTENT,
  );
  if (!created.ok) {
    throw new Error("карта не создалась");
  }
  // Для записи важно только, что состояния различаются.
  return {
    gameVersion: "test",
    initial: created.state,
    commands: [],
    state: { ...created.state, day },
  };
}

interface FakeStorage extends SaveStorage {
  readonly copies: [string | null, string | null];
  readonly writes: SaveSlot[];
  failing: boolean;
}

export function fakeStorage(): FakeStorage {
  const fake: FakeStorage = {
    copies: [null, null],
    writes: [],
    failing: false,
    read: (slot) => Promise.resolve(fake.copies[slot]),
    write: async (slot, text) => {
      await Promise.resolve();
      fake.writes.push(slot);
      if (fake.failing) {
        // Оборванная запись: в копии остался обрывок.
        fake.copies[slot] = text.slice(0, 30);
        throw new Error("нет места");
      }
      fake.copies[slot] = text;
    },
  };
  return fake;
}
