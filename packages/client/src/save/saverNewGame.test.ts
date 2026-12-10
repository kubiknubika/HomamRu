import { describe, expect, it } from "vitest";
import { createSaver } from "./saver.ts";
import { bodyOnDay, fakeStorage } from "./saverTestSupport.ts";

describe("новая игра при отказе записи", () => {
  it.each([false, true])(
    "новое подтверждение предупреждает, команды не спамят (неизвестные копии: %s)",
    async (resetUnknown) => {
      const storage = fakeStorage();
      storage.failing = true;
      const warnings: boolean[] = [];
      const saver = createSaver(storage, { seq: -1, slot: null, resetUnknown }, (pending) =>
        warnings.push(pending),
      );
      saver.save(bodyOnDay(1), true);
      await saver.idle();
      saver.save(bodyOnDay(2));
      await saver.idle();
      expect(warnings).toEqual([resetUnknown]);
      saver.save(bodyOnDay(1), true);
      await saver.idle();
      saver.save(bodyOnDay(2));
      await saver.idle();
      expect(warnings).toEqual([resetUnknown, resetUnknown]);
    },
  );

  it.each([false, true])(
    "успешная запись новой партии не предупреждает и позволяет сообщить о следующем сбое (%s)",
    async (resetUnknown) => {
      const storage = fakeStorage();
      storage.failing = true;
      const warnings: boolean[] = [];
      const saver = createSaver(storage, { seq: -1, slot: null, resetUnknown }, (pending) => {
        warnings.push(pending);
      });
      saver.save(bodyOnDay(1));
      await saver.idle();
      storage.failing = false;
      saver.save(bodyOnDay(2), true);
      await saver.idle();
      expect(warnings).toEqual([resetUnknown]);
      storage.failing = true;
      saver.save(bodyOnDay(3));
      await saver.idle();
      expect(warnings).toEqual([resetUnknown, false]);
    },
  );

  it("новая игра в очереди не теряет признак при последующих командах и отложенном отказе старой записи", async () => {
    const storage = fakeStorage();
    let rejectFirst!: (reason: Error) => void;
    const first = new Promise<void>((_resolve, reject) => {
      rejectFirst = reject;
    });
    let writes = 0;
    const days: number[] = [];
    storage.write = async (_slot, text) => {
      writes += 1;
      days.push(JSON.parse(text.slice(text.indexOf("\n") + 1)).state.day as number);
      if (writes === 1) await first;
      throw new Error("нет места");
    };
    const warnings: boolean[] = [];
    const saver = createSaver(storage, { seq: -1, slot: null, resetUnknown: true }, (pending) =>
      warnings.push(pending),
    );
    saver.save(bodyOnDay(8));
    saver.save(bodyOnDay(1), true);
    saver.save(bodyOnDay(2));
    saver.save(bodyOnDay(3));
    rejectFirst(new Error("нет места"));
    await saver.idle();
    expect(days).toEqual([8, 3]);
    // Старая ошибка устарела: новое предупреждение относится к новой партии.
    expect(warnings).toEqual([true]);
    saver.save(bodyOnDay(4));
    await saver.idle();
    expect(warnings).toEqual([true]);
  });
});
