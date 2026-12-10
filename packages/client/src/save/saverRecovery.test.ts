import { chooseSave, encodeSave } from "@homamru/data";
import type { SaveSlot } from "@homamru/data";
import { describe, expect, it } from "vitest";
import { createSaver } from "./saver.ts";
import { DEFAULTS, bodyOnDay, fakeStorage } from "./saverTestSupport.ts";

describe("повторные отказы сохранения", () => {
  it("после восстановления новый отказ снова предупреждает, но не спамит при непрерывном отказе", async () => {
    const storage = fakeStorage();
    let warnings = 0;
    const saver = createSaver(storage, { seq: -1, slot: null }, () => {
      warnings += 1;
    });
    saver.save(bodyOnDay(1));
    await saver.idle();
    storage.failing = true;
    for (const day of [2, 3]) {
      saver.save(bodyOnDay(day));
      await saver.idle();
    }
    expect(warnings).toBe(1);
    storage.failing = false;
    saver.save(bodyOnDay(4));
    await saver.idle();
    expect(chooseSave(storage.copies, DEFAULTS)).toMatchObject({
      kind: "ok",
      record: { state: { day: 4 } },
    });
    storage.failing = true;
    for (const day of [5, 6]) {
      saver.save(bodyOnDay(day));
      await saver.idle();
    }
    expect(warnings).toBe(2);
    expect(chooseSave(storage.copies, DEFAULTS)).toMatchObject({
      kind: "ok",
      record: { state: { day: 4 } },
    });
  });

  it("восстановление очередью после отложенного отказа разрешает предупредить о новом сбое", async () => {
    const storage = fakeStorage();
    const write = storage.write;
    let rejectFirst!: (error: Error) => void;
    let resolveSecond!: () => void;
    let secondStarted!: () => void;
    const first = new Promise<void>((_resolve, reject) => {
      rejectFirst = reject;
    });
    const second = new Promise<void>((resolve) => {
      resolveSecond = resolve;
    });
    const started = new Promise<void>((resolve) => {
      secondStarted = resolve;
    });
    let calls = 0;
    storage.write = async (slot, text) => {
      calls += 1;
      if (calls === 1) await first;
      if (calls === 2) {
        secondStarted();
        await second;
      }
      await write(slot, text);
    };
    let warnings = 0;
    const saver = createSaver(storage, { seq: -1, slot: null }, () => {
      warnings += 1;
    });
    saver.save(bodyOnDay(1));
    saver.save(bodyOnDay(2));
    saver.save(bodyOnDay(3));
    rejectFirst(new Error("нет места"));
    await started;
    expect(warnings).toBe(1);
    resolveSecond();
    await saver.idle();
    expect(chooseSave(storage.copies, DEFAULTS)).toMatchObject({
      kind: "ok",
      record: { state: { day: 3 } },
    });
    storage.failing = true;
    saver.save(bodyOnDay(4));
    await saver.idle();
    expect(warnings).toBe(2);
    expect(chooseSave(storage.copies, DEFAULTS)).toMatchObject({
      kind: "ok",
      record: { state: { day: 3 } },
    });
  });

  it.each([0, 1] as const)(
    "отказ слота %s: причина предупреждения меняется после завершения замены",
    async (failedSlot) => {
      const storage = fakeStorage();
      const write = storage.write;
      const denied = new Set<SaveSlot>([failedSlot]);
      storage.write = async (slot, text) => {
        if (denied.has(slot)) throw new Error("нет прав");
        await write(slot, text);
      };
      const pending: boolean[] = [];
      const saver = createSaver(
        storage,
        { seq: -1, slot: null, resetUnknown: true },
        (resetPending: boolean) => {
          pending.push(resetPending);
        },
      );
      saver.save(bodyOnDay(1));
      await saver.idle();
      expect(pending).toEqual([true]);
      denied.delete(failedSlot);
      saver.save(bodyOnDay(2));
      await saver.idle();
      denied.add(0);
      saver.save(bodyOnDay(3));
      await saver.idle();
      expect(pending).toEqual([true, false]);
    },
  );

  it("частичная замена неизвестных копий не считается полным восстановлением", async () => {
    const storage = fakeStorage();
    storage.copies[1] = encodeSave(bodyOnDay(9), 51);
    const write = storage.write;
    const denied = new Set<SaveSlot>([0]);
    storage.write = async (slot, text) => {
      if (denied.has(slot)) throw new Error("нет прав");
      await write(slot, text);
    };
    let warnings = 0;
    const saver = createSaver(storage, { seq: -1, slot: null, resetUnknown: true }, () => {
      warnings += 1;
    });
    saver.save(bodyOnDay(1));
    await saver.idle();
    expect(warnings).toBe(1);
    denied.delete(0);
    denied.add(1);
    saver.save(bodyOnDay(2));
    await saver.idle();
    expect(warnings).toBe(1);
    expect(chooseSave(storage.copies, DEFAULTS)).toMatchObject({
      kind: "ok",
      record: { state: { day: 9 } },
    });
    denied.delete(1);
    saver.save(bodyOnDay(3));
    await saver.idle();
    expect(chooseSave(storage.copies, DEFAULTS)).toMatchObject({
      kind: "ok",
      record: { state: { day: 3 } },
    });
    denied.add(0);
    saver.save(bodyOnDay(4));
    await saver.idle();
    expect(warnings).toBe(2);
    expect(chooseSave(storage.copies, DEFAULTS)).toMatchObject({
      kind: "ok",
      record: { state: { day: 3 } },
    });
  });
});
