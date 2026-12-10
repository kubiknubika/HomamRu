import { afterEach, describe, expect, it, vi } from "vitest";
import { createSaver } from "./saver.ts";
import { bodyOnDay, fakeStorage } from "./saverTestSupport.ts";

afterEach(() => vi.useRealTimers());

describe("медленная очередь сохранения", () => {
  it("через 10 секунд сообщает об ожидании, остаётся видимой до конца очереди и не пишет параллельно", async () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const write = storage.write;
    const resolvers: (() => void)[] = [];
    storage.write = async (slot, text) => {
      await new Promise<void>((resolve) => resolvers.push(resolve));
      await write(slot, text);
    };
    const states: boolean[] = [];
    const saver = createSaver(
      storage,
      { seq: -1, slot: null },
      () => {},
      (slow) => states.push(slow),
    );
    saver.save(bodyOnDay(1));
    saver.save(bodyOnDay(2));
    saver.save(bodyOnDay(3));
    expect(resolvers).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(9999);
    expect(states).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(states).toEqual([true]);
    resolvers.shift()?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(resolvers).toHaveLength(1);
    expect(states).toEqual([true]);
    resolvers.shift()?.();
    await saver.idle();
    expect(states).toEqual([true, false]);
    expect(storage.writes).toEqual([0, 1]);
  });

  it("быстрая запись не вызывает статус; поздний отказ завершает ожидание и предупреждает об ошибке", async () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const states: boolean[] = [];
    let errors = 0;
    const saver = createSaver(
      storage,
      { seq: -1, slot: null },
      () => {
        errors += 1;
      },
      (slow) => states.push(slow),
    );
    saver.save(bodyOnDay(1));
    await saver.idle();
    await vi.advanceTimersByTimeAsync(10000);
    expect(states).toEqual([]);
    let reject!: (reason: Error) => void;
    storage.write = () =>
      new Promise<void>((_resolve, fail) => {
        reject = fail;
      });
    saver.save(bodyOnDay(2));
    await vi.advanceTimersByTimeAsync(10000);
    expect(states).toEqual([true]);
    reject(new Error("нет места"));
    await saver.idle();
    expect(states).toEqual([true, false]);
    expect(errors).toBe(1);
  });

  it("при замене неизвестных копий ждёт вторую запись и различает её поздний отказ", async () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const write = storage.write;
    let rejectSecond!: (reason: Error) => void;
    let calls = 0;
    storage.write = async (slot, text) => {
      calls += 1;
      if (calls === 2)
        await new Promise<void>((_resolve, reject) => {
          rejectSecond = reject;
        });
      await write(slot, text);
    };
    const states: boolean[] = [];
    const errors: boolean[] = [];
    const saver = createSaver(
      storage,
      { seq: -1, slot: null, resetUnknown: true },
      (pending) => errors.push(pending),
      (slow) => states.push(slow),
    );
    saver.save(bodyOnDay(1));
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(2);
    await vi.advanceTimersByTimeAsync(10000);
    expect(states).toEqual([true]);
    rejectSecond(new Error("нет места"));
    await saver.idle();
    expect(errors).toEqual([true]);
    expect(states).toEqual([true, false]);
    saver.save(bodyOnDay(2));
    await saver.idle();
    expect(storage.writes).toEqual([0, 1]);
    expect(states).toEqual([true, false]);
  });

  it("синхронный отказ отменяет таймер без ложного оповещения", async () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    storage.write = () => {
      throw new Error("нет места");
    };
    const states: boolean[] = [];
    let errors = 0;
    const saver = createSaver(
      storage,
      { seq: -1, slot: null },
      () => {
        errors += 1;
      },
      (slow) => states.push(slow),
    );
    saver.save(bodyOnDay(1));
    await saver.idle();
    await vi.advanceTimersByTimeAsync(10000);
    expect(states).toEqual([]);
    expect(errors).toBe(1);
  });

  it("устаревший отказ не скрывает ожидание новой партии, а её отказ завершает ожидание и предупреждает", async () => {
    vi.useFakeTimers();
    const storage = fakeStorage();
    const failures: ((error: Error) => void)[] = [];
    storage.write = () =>
      new Promise<void>((_resolve, reject) => {
        failures.push(reject);
      });
    const states: boolean[] = [];
    const errors: boolean[] = [];
    const saver = createSaver(
      storage,
      { seq: -1, slot: null, resetUnknown: true },
      (pending) => errors.push(pending),
      (slow) => states.push(slow),
    );
    saver.save(bodyOnDay(8));
    saver.save(bodyOnDay(1), true);
    await vi.advanceTimersByTimeAsync(10000);
    expect(states).toEqual([true]);
    failures.shift()?.(new Error("старый отказ"));
    await vi.advanceTimersByTimeAsync(0);
    expect(failures).toHaveLength(1);
    expect(states).toEqual([true]);
    expect(errors).toEqual([]);
    failures.shift()?.(new Error("новый отказ"));
    await saver.idle();
    expect(states).toEqual([true, false]);
    expect(errors).toEqual([true]);
  });
});
