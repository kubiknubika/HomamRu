// Доигрывает сохранённую развилку и считает действия до исхода.
// node scripts/multiplayer-garrison-continuation.mjs /tmp/garrisonFocusOpening.json
import { readFileSync } from "node:fs";
import { chooseMapCommand, playComputerGame } from "../packages/core/src/index.ts";

const [path, ...extra] = process.argv.slice(2);
if (!path || extra.length) throw new Error("Укажите путь к записанному состоянию.");
const state = JSON.parse(readFileSync(path, "utf8"));
if (state.outcome !== null || state.battle !== null)
  throw new Error("Нужно состояние незавершённой партии на карте.");
const command = chooseMapCommand(state);
let byTime = false;
let battles = 0;
let hires = 0;
const captures = [];
const game = playComputerGame(state, state.map.daysLimit ?? 120, (current, events) => {
  for (const event of events) {
    if (event.type === "gameOver" && event.byTime === true) byTime = true;
    if (event.type === "battleStarted" && event.guardId === null) battles += 1;
    if (event.type === "heroHired") hires += 1;
    if (event.type === "townCaptured")
      captures.push({
        day: current.day,
        townId: event.townId,
        owner: event.owner,
        previousOwner: event.previousOwner,
      });
  }
});
if (game.problems.length || game.state.outcome !== "victory" || game.state.winner === null)
  throw new Error(`Партия не закончена: ${JSON.stringify(game.problems)}`);
process.stdout.write(
  `${JSON.stringify({ command, winner: game.state.winner, day: game.state.day, byTime, battles, hires, captures })}\n`,
);
