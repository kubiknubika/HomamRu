import { chooseSave, encodeSave } from "@homamru/data";
import { describe, expect, it } from "vitest";
import { createSaver } from "./saver.ts";
import { DEFAULTS, bodyOnDay, fakeStorage } from "./saverTestSupport.ts";

describe("отказ старой записи после выбора новой партии", () => {
  it.each([false, true])(
    "новая партия успешно записана, старый отказ не предупреждает (%s)",
    async (resetUnknown) => {
      const storage = fakeStorage();
      const write = storage.write;
      let rejectOld!: (error: Error) => void;
      const old = new Promise<void>((_resolve, reject) => {
        rejectOld = reject;
      });
      let writes = 0;
      storage.write = async (slot, text) => {
        writes += 1;
        if (writes === 1) await old;
        await write(slot, text);
      };
      const warnings: boolean[] = [];
      const saver = createSaver(storage, { seq: -1, slot: null, resetUnknown }, (pending) =>
        warnings.push(pending),
      );
      saver.save(bodyOnDay(8));
      saver.save(bodyOnDay(1), true);
      saver.save(bodyOnDay(2));
      rejectOld(new Error("старый отказ"));
      await saver.idle();
      expect(warnings).toEqual([]);
      expect(writes).toBe(resetUnknown ? 3 : 2);
    },
  );

  it.each([false, true])(
    "если новая запись тоже отказала, предупреждение есть ровно одно (%s)",
    async (resetUnknown) => {
      const storage = fakeStorage();
      let rejectOld!: (error: Error) => void;
      const old = new Promise<void>((_resolve, reject) => {
        rejectOld = reject;
      });
      let writes = 0;
      storage.write = async () => {
        writes += 1;
        if (writes === 1) await old;
        throw new Error("новый отказ");
      };
      const warnings: boolean[] = [];
      const saver = createSaver(storage, { seq: -1, slot: null, resetUnknown }, (pending) =>
        warnings.push(pending),
      );
      saver.save(bodyOnDay(8));
      saver.save(bodyOnDay(1), true);
      saver.save(bodyOnDay(2));
      rejectOld(new Error("старый отказ"));
      await saver.idle();
      expect(writes).toBe(2);
      expect(warnings).toEqual([resetUnknown]);
    },
  );

  it("отказ второй копии новой партии после старого отказа не скрывается; повтор завершает замену", async () => {
    const storage = fakeStorage();
    storage.copies[1] = encodeSave(bodyOnDay(9), 51);
    const write = storage.write;
    let rejectOld!: (error: Error) => void;
    const old = new Promise<void>((_resolve, reject) => {
      rejectOld = reject;
    });
    let writes = 0;
    let denySecond = true;
    storage.write = async (slot, text) => {
      writes += 1;
      if (writes === 1) await old;
      if (slot === 1 && denySecond) throw new Error("вторая копия недоступна");
      await write(slot, text);
    };
    const warnings: boolean[] = [];
    const saver = createSaver(storage, { seq: -1, slot: null, resetUnknown: true }, (pending) =>
      warnings.push(pending),
    );
    saver.save(bodyOnDay(8));
    saver.save(bodyOnDay(1), true);
    rejectOld(new Error("старый отказ"));
    await saver.idle();
    expect(warnings).toEqual([true]);
    expect(chooseSave(storage.copies, DEFAULTS)).toMatchObject({
      kind: "ok",
      record: { state: { day: 9 } },
    });
    denySecond = false;
    saver.save(bodyOnDay(2));
    await saver.idle();
    expect(chooseSave(storage.copies, DEFAULTS)).toMatchObject({
      kind: "ok",
      record: { state: { day: 2 } },
    });
  });
});
