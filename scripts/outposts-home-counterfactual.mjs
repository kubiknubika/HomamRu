// Одна развилка из сохранённого состояния: обычный выбор против законного конца хода.
// Старый снимок проходит через миграцию сохранений; версия без mapKnowledge полностью разведана.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { applyCommand, chooseMapCommand, playComputerGame } from "../packages/core/src/index.ts";
import { loadDefaults } from "../packages/cli/src/files.ts";
import { readState } from "../packages/data/src/state.ts";

if (process.argv.length !== 2) throw new Error("Состояние читается из stdin.");
const state = readState(JSON.parse(readFileSync(0, "utf8")), loadDefaults());
if (
  state === null ||
  state.outcome !== null ||
  state.battle !== null ||
  state.currentPlayer !== 0 ||
  state.map?.id !== "four-outposts"
)
  throw new Error("Нужно незавершённое положение первого игрока на заставах.");
const hero = state.heroes.find((h) => h.owner === 0),
  town = state.objects.find((o) => o.type === "town" && o.id === "o1" && o.owner === 0);
if (!hero || !town || hero.x !== town.x || hero.y !== town.y)
  throw new Error("Герой не в исходном городе.");
const originalCommand = chooseMapCommand(state);
if (originalCommand.type !== "moveHero" || originalCommand.heroId !== hero.id)
  throw new Error("ИИ не выбрал выход героя.");
const forcedCommand = { type: "endTurn", player: 0 },
  changed = applyCommand(state, forcedCommand);
if (!changed.ok) throw new Error(`Пропуск не принят: ${changed.code}`);
const hash = (s) => createHash("sha256").update(JSON.stringify(s)).digest("hex");
function finish(initial, startingEvents = []) {
  let byTime = false,
    firstTownLoss = null;
  function observe(current, events) {
    for (const event of events) {
      if (event.type === "gameOver" && event.byTime === true) byTime = true;
      if (
        event.type === "townCaptured" &&
        event.townId === "o1" &&
        event.previousOwner === 0 &&
        firstTownLoss === null
      )
        firstTownLoss = { day: current.day, ...event };
    }
  }
  observe(initial, startingEvents);
  const game = playComputerGame(initial, initial.map.daysLimit ?? 120, observe);
  if (game.problems.length || game.state.outcome !== "victory" || game.state.winner === null)
    throw new Error(`Игра не завершилась: ${JSON.stringify(game.problems)}`);
  let replay = initial;
  let firstHeroMove = null;
  for (const command of game.commands) {
    if (replay.battle === null && command.type === "moveHero" && command.player === 0) {
      const mover = replay.heroes.find((h) => h.id === command.heroId);
      if (!mover) throw new Error("Нет перемещаемого героя");
      firstHeroMove = { day: replay.day, from: { x: mover.x, y: mover.y }, command };
      break;
    }
    const result = applyCommand(replay, command);
    if (!result.ok) throw new Error("Повтор команды отклонён");
    replay = result.state;
  }
  return {
    result: { winner: game.state.winner, day: game.state.day, byTime },
    firstTownLoss,
    firstHeroMove,
    finalFingerprint: hash(game.state),
  };
}
process.stdout.write(
  `${JSON.stringify({ initialFingerprint: hash(state), originalCommand, forcedCommand, ordinary: finish(state), forced: finish(changed.state, changed.events) }, null, 2)}\n`,
);
