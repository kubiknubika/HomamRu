// Разовый контрфакт: захват нейтральной шахты с возвратом до конца третьего хода первого игрока.
// node scripts/multiplayer-opening-mine.mjs four-outposts 1 6
import { createHash } from "node:crypto";
import {
  applyCommand,
  chooseBattleCommand,
  chooseMapCommand,
  createGame,
  playComputerGame,
  TURN_COMMAND_LIMIT,
} from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations } from "./multiplayer-balance-lib.mjs";
import { mineRoundTrip } from "./multiplayer-opening-mine-lib.mjs";

const [mapId, firstText, countText, ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  !mapId ||
  !/^[a-z0-9-]+$/.test(mapId) ||
  extra.length ||
  ![first, count, first + count - 1].every((n) => Number.isSafeInteger(n) && n > 0)
)
  throw new Error("Укажите карту, первый сид и число сидов.");
const map = loadRivalsMap(mapId);
if (map.players.length !== 3 && map.players.length !== 4)
  throw new Error("Нужна карта на 3–4 игроков.");
const content = loadDefaults();
const games = [];
const failures = [];
function finish(state) {
  let byTime = false;
  const game = playComputerGame(state, map.daysLimit ?? 120, (_state, events) => {
    byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
  });
  if (game.problems.length || game.state.outcome !== "victory" || game.state.winner === null)
    throw new Error(`Незавершённая партия: ${JSON.stringify(game.problems)}`);
  return { winner: game.state.winner, day: game.state.day, byTime };
}
for (const order of permutations(map.players.map((_, index) => index))) {
  for (let seed = first; seed < first + count; seed++) {
    try {
      const created = createGame(assignSides(map, order), seed, content);
      if (!created.ok) throw new Error(JSON.stringify(created.errors));
      let state = created.state;
      let mapCommands = 0;
      let n = 0;
      while (state.outcome === null && state.day <= 3 && ++n < 100000) {
        const command =
          state.battle === null ? chooseMapCommand(state) : chooseBattleCommand(state.battle.state);
        if (!command) throw new Error("Нет команды");
        if (state.day === 3 && state.currentPlayer === 0 && command.type === "endTurn") break;
        if (command.type === "endTurn") mapCommands = 0;
        else if (state.battle === null && ++mapCommands > TURN_COMMAND_LIMIT)
          throw new Error("Ход не кончается");
        const result = applyCommand(state, command);
        if (!result.ok) throw new Error(result.message);
        state = result.state;
      }
      if (state.outcome !== null || state.day !== 3 || state.currentPlayer !== 0 || n >= 100000)
        throw new Error("Не найден момент развилки");
      const fingerprint = createHash("sha256").update(JSON.stringify(state)).digest("hex");
      const ordinary = finish(state);
      const branch = mineRoundTrip(state);
      if (!branch) {
        games.push({ seed, order, fingerprint, ordinary, alternative: null });
        continue;
      }
      const { state: returned, ...commands } = branch;
      const next = chooseMapCommand(returned);
      const alternative = finish(returned);
      games.push({ seed, order, fingerprint, ordinary, alternative, commands, next });
    } catch (error) {
      failures.push({ seed, order, error: String(error) });
    }
  }
}
process.stdout.write(
  `${JSON.stringify({ mapId, firstSeed: first, seedCount: count, games, failures })}\n`,
);
if (failures.length || games.length !== count * permutations(map.players.map((_, i) => i)).length)
  process.exitCode = 1;
