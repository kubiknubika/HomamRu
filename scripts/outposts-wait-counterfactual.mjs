// Исследовательская развилка из снимка: принудительно завершить до N ходов первого игрока.
// Старый снимок проходит через миграцию сохранений; версия без mapKnowledge полностью разведана.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  applyCommand,
  chooseBattleCommand,
  chooseMapCommand,
  playComputerGame,
} from "../packages/core/src/index.ts";
import { loadDefaults } from "../packages/cli/src/files.ts";
import { readState } from "../packages/data/src/state.ts";

const [countText, ...extra] = process.argv.slice(2),
  count = Number(countText);
if (extra.length || !/^[1-4]$/.test(countText ?? "") || !Number.isInteger(count))
  throw new Error("Укажите от одного до четырёх ходов.");
let state = readState(JSON.parse(readFileSync(0, "utf8")), loadDefaults());
const start = state?.day;
if (
  state === null ||
  state.map.id !== "four-outposts" ||
  state.outcome !== null ||
  state.battle !== null ||
  state.currentPlayer !== 0 ||
  !Number.isInteger(start)
)
  throw new Error("Нужно начальное положение первого игрока на заставах.");
const atHome = (s) => {
  const h = s.heroes.find((hero) => hero.owner === 0);
  const t = s.objects.find((o) => o.type === "town" && o.id === "o1" && o.owner === 0);
  return !!h && !!t && h.x === t.x && h.y === t.y;
};
if (!atHome(state)) throw new Error("Герой не в исходном городе.");
const hash = (s) => createHash("sha256").update(JSON.stringify(s)).digest("hex"),
  initialFingerprint = hash(state);
const forcedDays = [];
let firstTownLoss = null,
  byTime = false,
  steps = 0;
function observe(before, events) {
  for (const event of events) {
    if (
      event.type === "townCaptured" &&
      event.townId === "o1" &&
      event.previousOwner === 0 &&
      firstTownLoss === null
    )
      firstTownLoss = { day: before.day, ...event };
    if (event.type === "gameOver" && event.byTime === true) byTime = true;
  }
}
while (state.outcome === null && forcedDays.length < count && steps++ < 20000) {
  const shouldForce = state.battle === null && state.currentPlayer === 0;
  if (shouldForce && (state.day !== start + forcedDays.length || !atHome(state))) break;
  const command = shouldForce
    ? { type: "endTurn", player: 0 }
    : state.battle === null
      ? chooseMapCommand(state)
      : chooseBattleCommand(state.battle.state);
  if (!command) throw new Error("Нет команды в бою.");
  if (shouldForce) forcedDays.push(state.day);
  const before = state,
    result = applyCommand(before, command);
  if (!result.ok) throw new Error(`Команда отклонена: ${result.code}`);
  observe(before, result.events);
  state = result.state;
}
if (steps >= 20000) throw new Error("Слишком много команд до развилки.");
const game = playComputerGame(state, state.map.daysLimit ?? 120, (current, events) =>
  observe(current, events),
);
if (game.problems.length || game.state.outcome !== "victory" || game.state.winner === null)
  throw new Error(`Игра не завершилась: ${JSON.stringify(game.problems)}`);
process.stdout.write(
  `${JSON.stringify({ initialFingerprint, requestedTurns: count, forcedDays, completed: forcedDays.length === count, result: { winner: game.state.winner, day: game.state.day, byTime }, firstTownLoss, finalFingerprint: hash(game.state) }, null, 2)}\n`,
);
