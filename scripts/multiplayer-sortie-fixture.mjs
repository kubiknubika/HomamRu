// Снимок исходной партии до опытного изменения ИИ.
// node scripts/multiplayer-sortie-fixture.mjs > /tmp/sortieOpening.json
import {
  applyCommand,
  chooseBattleCommand,
  chooseMapCommand,
  createGame,
} from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides } from "./multiplayer-balance-lib.mjs";

const map = assignSides(loadRivalsMap("four-outposts"), [0, 1, 2, 3]);
const created = createGame(map, 1, loadDefaults());
if (!created.ok) throw new Error(JSON.stringify(created.errors));
let state = created.state;
let reached = false;
for (let n = 0; n < 30000 && state.outcome === null && state.day <= 3; n += 1) {
  const command =
    state.battle === null ? chooseMapCommand(state) : chooseBattleCommand(state.battle.state);
  if (!command) throw new Error("Нет команды");
  if (
    state.day === 3 &&
    state.currentPlayer === 0 &&
    state.battle === null &&
    command.type === "endTurn"
  ) {
    reached = true;
    break;
  }
  const applied = applyCommand(state, command);
  if (!applied.ok) throw new Error(applied.message);
  state = applied.state;
}
if (!reached) throw new Error("Не найдена нужная позиция");
process.stdout.write(`${JSON.stringify(state)}\n`);
