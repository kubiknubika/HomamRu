// Положение до исходной команды обороны. Запускать до применения опытного патча.
// node scripts/multiplayer-threat-fixture.mjs > /tmp/earliestThreatOpening.json
import {
  applyCommand,
  chooseBattleCommand,
  chooseMapCommand,
  createGame,
  TURN_COMMAND_LIMIT,
} from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides } from "./multiplayer-balance-lib.mjs";

const map = assignSides(loadRivalsMap("four-outposts"), [0, 1, 2, 3]);
const created = createGame(map, 1, loadDefaults());
if (!created.ok) throw new Error(JSON.stringify(created.errors));
let state = created.state;
let mapCommands = 0;
let reached = false;
for (let i = 0; i < 100000 && state.outcome === null && state.day <= 10; i += 1) {
  const command =
    state.battle === null ? chooseMapCommand(state) : chooseBattleCommand(state.battle.state);
  if (!command) throw new Error("Нет команды боя");
  if (state.day === 10 && state.currentPlayer === 2 && command.type === "endTurn") {
    reached = true;
    break;
  }
  if (command.type === "endTurn") mapCommands = 0;
  else if (state.battle === null && ++mapCommands > TURN_COMMAND_LIMIT)
    throw new Error("Ход не кончается");
  const applied = applyCommand(state, command);
  if (!applied.ok) throw new Error(applied.message);
  state = applied.state;
}
if (!reached) throw new Error("Не найдена позиция для сравнения угроз");
process.stdout.write(`${JSON.stringify(state)}\n`);
