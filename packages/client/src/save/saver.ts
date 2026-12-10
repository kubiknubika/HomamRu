/**
 * Пишет автосохранение: по очереди в две копии, всегда поверх более старой.
 * Спецификация: docs/mechanics/04-save.md, раздел «Надёжность записи».
 */
import { encodeSave } from "@homamru/data";
import type { SaveBody, SaveSlot } from "@homamru/data";
import type { SaveStorage } from "./saveStorage.ts";

export interface Saver {
  /** Ставит запись в очередь. Новая партия начинает отдельную серию предупреждений. */
  save(body: SaveBody, newGame?: boolean): void;
  /** Ждёт, пока очередь опустеет. Нужен тестам. */
  idle(): Promise<void>;
}

export interface SaverStart {
  /** Порядковый номер последней записи в хранилище; `-1`, если записей нет. */
  readonly seq: number;
  /** Копия, в которой лежит последняя целая запись; `null`, если её нет. */
  readonly slot: SaveSlot | null;
  /** Только после подтверждения новой игры, когда старые копии прочитать нельзя. */
  readonly resetUnknown?: boolean;
}

/** `resetPending` означает, что при ошибке замена неизвестных копий ещё не завершена. */
export function createSaver(
  storage: SaveStorage,
  start: SaverStart,
  onError: (resetPending: boolean) => void,
  onSlow?: (slow: boolean) => void,
): Saver {
  let { seq } = start;
  // Номера старых копий неизвестны: после подтверждения надо заменить обе.
  let remainingReset = start.resetUnknown === true ? 2 : 0;
  /** Копия с последней целой записью: её не трогаем, пишем в другую. */
  let good: SaveSlot | null = start.slot;
  let pending: { body: SaveBody; newGame: boolean } | null = null;
  let running: Promise<void> = Promise.resolve();
  let busy = false;
  let reported = false;
  let slow = false;
  let slowTimer: ReturnType<typeof setTimeout> | null = null;

  function startWaiting(): void {
    if (onSlow === undefined) return;
    slowTimer = setTimeout(() => {
      slowTimer = null;
      slow = true;
      onSlow(true);
    }, 10_000);
  }

  function stopWaiting(): void {
    if (slowTimer !== null) clearTimeout(slowTimer);
    slowTimer = null;
    if (slow) {
      slow = false;
      onSlow?.(false);
    }
  }

  // Во время await другие вызовы save могут заменить очередь.
  function newGamePending(): boolean {
    return pending?.newGame === true;
  }

  async function pump(): Promise<void> {
    while (pending !== null) {
      const { body, newGame } = pending;
      pending = null;
      // Сбрасываем при начале записи новой партии, а не при постановке в очередь:
      // запоздалый отказ предыдущей записи не должен скрыть следующий отказ.
      if (newGame) reported = false;
      const writes = remainingReset > 0 ? remainingReset : 1;
      for (let index = 0; index < writes; index += 1) {
        const slot: SaveSlot = good === 0 ? 1 : 0;
        seq += 1;
        try {
          await storage.write(slot, encodeSave(body, seq));
          good = slot;
          if (remainingReset > 0) remainingReset -= 1;
          // После полной записи следующая серия отказов заслуживает нового предупреждения.
          if (remainingReset === 0) reported = false;
        } catch {
          // Отказ предыдущей партии устарел, если уже ждёт новая. Её собственный
          // отказ всё равно покажет предупреждение; другую копию пока не трогаем.
          if (!reported && !newGamePending()) {
            reported = true;
            onError(remainingReset > 0);
          }
          break;
        }
      }
    }
    busy = false;
    stopWaiting();
  }

  return {
    save: (body, newGame = false) => {
      // Команды могут вытеснить запись новой игры, но не её новую серию предупреждений.
      pending = { body, newGame: newGame || pending?.newGame === true };
      if (!busy) {
        busy = true;
        startWaiting();
        running = pump();
      }
    },
    idle: () => running,
  };
}
