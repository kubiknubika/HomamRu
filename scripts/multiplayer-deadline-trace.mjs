// Повтор партии без вмешательства: node scripts/multiplayer-deadline-trace.mjs four-outposts 2 0,1,2,3
// Необязательный четвёртый аргумент — индекс команды (с нуля): вывести полное состояние до неё.
import { createHash } from "node:crypto";
import {
  applyCommand,
  armyValue,
  createGame,
  playComputerGame,
} from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides } from "./multiplayer-balance-lib.mjs";

const [mapId, seedText, orderText, indexText, ...extra] = process.argv.slice(2);
const seed = Number(seedText);
const order = orderText?.split(",").map(Number);
const snapshotIndex = indexText === undefined ? null : Number(indexText);
if (
  !mapId ||
  !/^[a-z0-9-]+$/.test(mapId) ||
  !Number.isSafeInteger(seed) ||
  seed < 1 ||
  !order ||
  orderText.split(",").some((part) => !/^(0|[1-9]\d*)$/.test(part)) ||
  (indexText !== undefined &&
    (!/^(0|[1-9]\d*)$/.test(indexText) || !Number.isSafeInteger(snapshotIndex))) ||
  extra.length
)
  throw new Error(
    "Укажите карту, положительный сид, перестановку и необязательный индекс команды.",
  );
const map = loadRivalsMap(mapId);
const created = createGame(assignSides(map, order), seed, loadDefaults());
if (!created.ok) throw new Error(JSON.stringify(created.errors));
const hash = (state) => createHash("sha256").update(JSON.stringify(state)).digest("hex");
const initialFingerprint = hash(created.state);
let byTime = false;
const game = playComputerGame(created.state, map.daysLimit ?? 120, (_state, events) => {
  byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
});
if (game.problems.length || game.state.outcome !== "victory" || game.state.winner === null)
  throw new Error(`Партия не завершилась: ${JSON.stringify(game.problems)}`);
if (snapshotIndex !== null && snapshotIndex >= game.commands.length)
  throw new Error("Нет команды с таким индексом.");
let state = created.state;
const commands = [];
const turns = [];
const events = [];
let snapshot = null;
const watched = new Set([
  "battleStarted",
  "battleFinished",
  "townCaptured",
  "heroHired",
  "gameOver",
]);
for (const [index, command] of game.commands.entries()) {
  const day = state.day;
  const onMap = state.battle === null;
  if (index === snapshotIndex) snapshot = state;
  commands.push({
    day,
    player: state.currentPlayer,
    onMap,
    command,
    ...(onMap ? { before: hash(state) } : {}),
  });
  const applied = applyCommand(state, command);
  if (!applied.ok) throw new Error(`Повтор команды ${index}: ${applied.message}`);
  state = applied.state;
  for (const event of applied.events) {
    if (watched.has(event.type)) {
      const hero =
        event.type === "heroHired" ? state.heroes.find((item) => item.id === event.heroId) : null;
      events.push({ index, day, event, ...(hero ? { owner: hero.owner } : {}) });
    }
    if (event.type === "turnEnded") {
      turns.push({
        index,
        day,
        player: event.player,
        heroes: state.heroes.map((hero) => ({
          id: hero.id,
          owner: hero.owner,
          x: hero.x,
          y: hero.y,
          value: armyValue(state, hero.army),
        })),
        towns: state.objects
          .filter((object) => object.type === "town")
          .map((town) => ({
            id: town.id,
            owner: town.owner,
            x: town.x,
            y: town.y,
            garrison: armyValue(state, town.garrison),
          })),
        players: state.players.map((player) => ({
          id: player.id,
          eliminated: player.eliminated,
          gold: player.resources.gold,
        })),
      });
    }
  }
}
const finalFingerprint = hash(state);
if (finalFingerprint !== hash(game.state))
  throw new Error("Повтор не совпал с результатом партии.");
if (snapshotIndex !== null) {
  process.stdout.write(`${JSON.stringify(snapshot)}\n`);
} else {
  process.stdout.write(
    `${JSON.stringify({ mapId, seed, order, initialFingerprint, result: { winner: state.winner, day: state.day, byTime }, finalFingerprint, commands, turns, events })}\n`,
  );
}
