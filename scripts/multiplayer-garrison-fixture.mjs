// Воспроизведение записанного положения для опыта с гарнизоном. Запускать до применения патча.
// node scripts/multiplayer-garrison-fixture.mjs > /tmp/garrisonFocusOpening.json
import { readFileSync } from "node:fs";
import { applyCommand, chooseBattleCommand, chooseMapCommand } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { recoverHomeBranch } from "./multiplayer-home-replay-lib.mjs";

const source = JSON.parse(
  readFileSync(
    new URL("../docs/analysis/multiplayer-after-battle-home-results.json", import.meta.url),
    "utf8",
  ),
);
const matches = source
  .filter((batch) => batch.mapId === "four-outposts")
  .flatMap((batch) => batch.games)
  .filter((entry) => entry.seed === 5 && entry.order.join(",") === "2,1,3,0");
if (matches.length !== 1) throw new Error("Не найдена одна сохранённая развилка");
let { returned: state } = recoverHomeBranch(
  loadRivalsMap("four-outposts"),
  loadDefaults(),
  matches[0],
);
let reached = false;
for (let n = 0; n < 100000 && state.outcome === null && state.day <= 85; n += 1) {
  const command =
    state.battle === null ? chooseMapCommand(state) : chooseBattleCommand(state.battle.state);
  if (!command) throw new Error("Нет команды");
  if (
    state.day === 85 &&
    state.currentPlayer === 1 &&
    state.battle === null &&
    command.type === "moveHero"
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
