// Срок карты и одиночная победа после сохранения: 04-save.md и 41-victory.md.
import { applyCommand, createGame } from "@homamru/core";
import { CONTENT } from "@homamru/core/testkit";
import { describe, expect, it } from "vitest";
import { encodeSave, verifySave } from "./save.ts";
import { decodeTestSave, readTestState } from "./testkit.ts";

function start(players = 1) {
  const created = createGame(
    {
      id: "deadline-save",
      name: "Срок",
      terrain: Array.from({ length: 8 }, () => "........"),
      players: Array.from({ length: players }, (_, index) => ({
        hero: { x: 7 * index, y: 7 * index, army: [{ creature: "militia", count: 10 }] },
      })),
      daysLimit: 1,
    },
    1,
    CONTENT,
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  return created.state;
}

describe("сохранение срока карты", () => {
  it.each([1, 2])("сохраняет предел в идущей партии с %i игроками", (players) => {
    const state = start(players);
    const body = { gameVersion: "test", initial: state, state, commands: [] };
    const decoded = decodeTestSave(encodeSave(body, 1));
    expect(decoded).toMatchObject({
      kind: "ok",
      record: { adapted: false, initial: state, state },
    });
    if (decoded.kind !== "ok") throw new Error("сохранение не прочитано");
    expect(verifySave(decoded.record)).toBe(true);
  });

  it("после загрузки идущей партии двух игроков срок по-прежнему завершает её", () => {
    const initial = start(2);
    const firstCommand = { type: "endTurn", player: 0 } as const;
    const first = applyCommand(initial, firstCommand);
    if (!first.ok) throw new Error(first.message);
    const body = { gameVersion: "test", initial, state: first.state, commands: [firstCommand] };
    const decoded = decodeTestSave(encodeSave(body, 1));
    if (decoded.kind !== "ok") throw new Error("сохранение не прочитано");
    expect(decoded.record.adapted).toBe(false);
    const result = applyCommand(decoded.record.state, { type: "endTurn", player: 1 });
    if (!result.ok) throw new Error(result.message);
    expect(result.state).toMatchObject({ day: 2, outcome: "victory", winner: 0 });
    expect(result.events.at(-1)).toMatchObject({ type: "gameOver", byTime: true });
  });

  it("сохраняет одиночную победу по сроку и воспроизводит команды", () => {
    const initial = start();
    const command = { type: "endTurn", player: 0 } as const;
    const result = applyCommand(initial, command);
    if (!result.ok) throw new Error(result.message);
    expect(result.state).toMatchObject({ day: 2, outcome: "victory", winner: 0 });
    const body = { gameVersion: "test", initial, state: result.state, commands: [command] };
    const decoded = decodeTestSave(encodeSave(body, 1));
    expect(decoded).toMatchObject({
      kind: "ok",
      record: { adapted: false, initial, state: result.state },
    });
    if (decoded.kind !== "ok") throw new Error("сохранение не прочитано");
    expect(verifySave(decoded.record)).toBe(true);
  });

  it("старую одиночную партию за пределом завершает следующая команда конца хода", () => {
    const old = { ...start(), day: 5 };
    const restored = readTestState(old);
    if (restored === null) throw new Error("состояние не прочитано");
    expect(restored.outcome).toBeNull();
    const result = applyCommand(restored, { type: "endTurn", player: 0 });
    if (!result.ok) throw new Error(result.message);
    expect(result.state).toMatchObject({ day: 6, outcome: "victory", winner: 0 });
    expect(result.events.at(-1)).toMatchObject({ type: "gameOver", byTime: true });
  });

  it("не принимает одиночную победу без прошедшего срока или с неверным победителем", () => {
    const state = start();
    for (const broken of [
      { ...state, outcome: "victory", winner: 0 },
      {
        ...state,
        day: 2,
        map: { ...state.map, daysLimit: undefined },
        outcome: "victory",
        winner: 0,
      },
      { ...state, day: 2, outcome: "victory", winner: 1 },
    ]) {
      expect(readTestState(broken)).toMatchObject({ outcome: null, winner: null });
    }
  });

  it("старые и повреждённые пределы читаются как отсутствие предела", () => {
    const state = start();
    for (const limit of [undefined, 0, -1, "не срок"]) {
      const read = readTestState({ ...state, map: { ...state.map, daysLimit: limit } });
      expect(read).not.toBeNull();
      expect(read?.map.daysLimit).toBeUndefined();
    }
  });
});
