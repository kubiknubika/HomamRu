// Сохранение новых многопользовательских партий и совместимость со старыми.
import { applyCommand, chooseBattleCommand, computerCommand, createGame } from "@homamru/core";
import type { Command } from "@homamru/core";
import { CONTENT } from "@homamru/core/testkit";
import { expect, it } from "vitest";
import { encodeSave, verifySave } from "./save.ts";
import { decodeTestSave } from "./testkit.ts";

it.each([2, 3, 4])("сохраняет и продолжает партию с %i игроками", (count) => {
  const created = createGame(
    {
      id: "many-save",
      name: "Проверка",
      terrain: Array.from({ length: 8 }, () => "........"),
      players: Array.from({ length: count }, (_, index) => ({
        kind: index === 0 ? "human" : "computer",
        hero: { x: index * 2, y: 0, army: [{ creature: "militia", count: 10 }] },
      })),
      objects: Array.from({ length: count }, (_, owner) => ({
        type: "town" as const,
        x: owner * 2,
        y: 7,
        owner,
        buildings: ["tavern"],
      })),
      daysLimit: 1,
    },
    1,
    CONTENT,
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  const initial = created.state;
  let state = initial;
  const commands = [];
  for (let player = 0; player < count - 1; player += 1) {
    const command = { type: "endTurn" as const, player };
    const next = applyCommand(state, command);
    if (!next.ok) throw new Error(next.message);
    state = next.state;
    commands.push(command);
  }
  const decoded = decodeTestSave(encodeSave({ gameVersion: "test", initial, state, commands }, 1));
  if (decoded.kind !== "ok") throw new Error("сохранение не прочитано");
  expect(decoded.record.adapted).toBe(false);
  expect(decoded.record.state).toEqual(state);
  expect(verifySave(decoded.record)).toBe(true);
  const next = applyCommand(decoded.record.state, { type: "endTurn", player: count - 1 });
  if (!next.ok) throw new Error(next.message);
  expect(next.state).toMatchObject({ day: 2, outcome: "victory", winner: 0 });
  const ended = decodeTestSave(
    encodeSave(
      {
        gameVersion: "test",
        initial,
        state: next.state,
        commands: [...commands, { type: "endTurn", player: count - 1 }],
      },
      2,
    ),
  );
  if (ended.kind !== "ok") throw new Error("итог не прочитан");
  expect(ended.record.adapted).toBe(false);
  expect(ended.record.state).toEqual(next.state);
  expect(verifySave(ended.record)).toBe(true);
});

it("повтор и загрузка боя компьютеров после выбытия человека", () => {
  const created = createGame(
    {
      id: "spectator-save",
      name: "Наблюдение",
      terrain: Array(8).fill("........"),
      daysLimit: 2,
      players: [
        { hero: { x: 2, y: 3, army: [{ creature: "militia", count: 1 }] } },
        { kind: "computer", hero: { x: 3, y: 3, army: [{ creature: "militia", count: 100 }] } },
        { kind: "computer", hero: { x: 4, y: 3, army: [{ creature: "militia", count: 1 }] } },
      ],
      objects: [
        { type: "town", x: 1, y: 1, owner: 1, buildings: ["tavern"] },
        { type: "town", x: 6, y: 6, owner: 2, buildings: ["tavern"] },
      ],
    },
    1,
    CONTENT,
  );
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  const initial = created.state;
  let state = initial;
  const commands: Command[] = [];
  function send(command: Command) {
    const next = applyCommand(state, command);
    if (!next.ok) throw new Error(next.message);
    state = next.state;
    commands.push(command);
  }
  send({ type: "endTurn", player: 0 });
  send({ type: "moveHero", player: 1, heroId: "B", path: ["W"] });
  for (let i = 0; state.battle !== null && i < 100; i += 1) {
    const command = chooseBattleCommand(state.battle.state);
    if (command === undefined) throw new Error("Нет команды боя");
    send(command);
  }
  expect(state.battle).toBeNull();
  expect(state.players[0]?.eliminated).toBe(true);
  expect(state.outcome).toBeNull();
  send({ type: "moveHero", player: 1, heroId: "B", path: ["E"] });
  expect(state.battle?.defenderHeroId).toBe("H2");
  const decoded = decodeTestSave(encodeSave({ gameVersion: "test", initial, state, commands }, 1));
  if (decoded.kind !== "ok") throw new Error("сохранение не прочитано");
  expect(decoded.record.adapted).toBe(false);
  expect(decoded.record.state).toEqual(state);
  expect(verifySave(decoded.record)).toBe(true);
  state = decoded.record.state;
  for (let i = 0; state.outcome === null && i < 5000; i += 1) {
    const command = computerCommand(state);
    if (command === undefined) throw new Error("Нет команды компьютера");
    send(command);
  }
  expect(state.outcome).toBe("victory");
  expect(state.winner).not.toBe(0);
  const ended = decodeTestSave(encodeSave({ gameVersion: "test", initial, state, commands }, 2));
  if (ended.kind !== "ok") throw new Error("итог не прочитан");
  expect(verifySave(ended.record)).toBe(true);
});
