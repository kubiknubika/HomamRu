// Чтение будущих форматов сохранения: неизвестные поля и символы местности безопасно нормализуются.
import { applyCommand } from "@homamru/core";
import { describe, expect, it } from "vitest";
import { encodeSave, verifySave } from "./save.ts";
import {
  decodeTestSave as decodeSave,
  FULL_STATE as FULL,
  readTestState as readState,
  withChecksumOf,
} from "./testkit.ts";

/** Запись с произвольным содержимым и верной контрольной суммой. */
function saveOf(record: unknown): string {
  return withChecksumOf(JSON.stringify(record));
}

describe("чего игра не знает — убирается", () => {
  /** Состояние «из будущего»: незнакомые поля на каждом уровне и незнакомые значения. */
  const future = {
    ...FULL,
    version: 99,
    weather: "rain",
    rng: { ...FULL.rng, stream: 3 },
    map: { ...FULL.map, terrain: ["..?.", ".#..", "..$.", "...."], underground: true },
    players: FULL.players.map((player) => ({
      ...player,
      colour: "red",
      resources: { ...player.resources, amber: 9 },
    })),
    heroes: FULL.heroes.map((hero) => ({ ...hero, artifacts: ["sword"] })),
    objects: [
      { ...FULL.objects[0], guardedBy: "dragon" },
      { id: "o2", type: "dragon-lair", x: 1, y: 3 },
      { id: "o9", type: "pile", x: 1, y: 2, resource: "amber", amount: 4 },
      FULL.objects[1],
      { id: "o10", type: "mine", x: 0, y: 2, kind: "sawmill", owner: null },
      { id: "o11", type: "mine", x: 40, y: 2, kind: "sawmill", owner: null },
      { ...FULL.objects[2], mood: "angry" },
      { ...FULL.objects[3], walls: 3 },
    ],
    battle: { round: 3 },
  };

  it("незнакомые поля, объекты и символы местности стираются без ошибки", () => {
    // Незнакомая местность стала обычной землёй: карта та же, что в FULL.
    expect(readState(future)).toEqual(FULL);
  });

  it("запись более новой версии загружается, история сбрасывается", () => {
    const text = saveOf({
      format: 7,
      stateVersion: 99,
      seq: 3,
      gameVersion: "9.0.0",
      cloud: { account: "x" },
      initial: future,
      commands: [{ type: "castSpell", player: 0 }],
      state: future,
    });
    const decoded = decodeSave(text);
    expect(decoded).toMatchObject({
      kind: "ok",
      record: { seq: 3, gameVersion: "9.0.0", commands: [], adapted: true },
    });
    const record = decoded.kind === "ok" ? decoded.record : undefined;
    expect(record?.initial).toEqual(record?.state);
    expect(record?.state).toEqual(readState(future));
  });

  it("после загрузки партия продолжается и сохраняется уже без пометки", () => {
    const loaded = decodeSave(saveOf({ state: future }));
    const record = loaded.kind === "ok" ? loaded.record : undefined;
    expect(record).toMatchObject({ seq: 0, gameVersion: "неизвестно", adapted: true });
    const state = record?.state ?? FULL;
    const command = { type: "endTurn", player: 1 } as const;
    const result = applyCommand(state, command);
    expect(result.ok).toBe(true);
    const next = result.ok ? result.state : state;
    const body = { gameVersion: "test", initial: state, commands: [command], state: next };
    expect(verifySave(body)).toBe(true);
    expect(decodeSave(encodeSave(body, 1))).toEqual({
      kind: "ok",
      record: { ...body, seq: 1, adapted: false },
    });
  });
});
