// Повтор до первой команды перемещения игрока в указанный день.
// node scripts/multiplayer-home-decision.mjs four-outposts 5 2,1,3,0 85 1
import { readFileSync } from "node:fs";
import {
  applyCommand,
  armyValue,
  chooseBattleCommand,
  chooseMapCommand,
} from "../packages/core/src/index.ts";
import { findOpponentPath } from "../packages/core/src/pathfinding.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { recoverHomeBranch } from "./multiplayer-home-replay-lib.mjs";

const [mapId, seedText, orderText, dayText, playerText, ...extra] = process.argv.slice(2);
const seed = Number(seedText);
const day = Number(dayText);
const player = Number(playerText);
const order = orderText?.split(",").map(Number);
if (
  !mapId ||
  !/^[a-z0-9-]+$/.test(mapId) ||
  !Number.isSafeInteger(seed) ||
  seed < 1 ||
  !order ||
  !Number.isSafeInteger(day) ||
  day < 1 ||
  !Number.isSafeInteger(player) ||
  player < 0 ||
  extra.length
) {
  throw new Error("Укажите карту, сид, перестановку, день и номер игрока с нуля.");
}
const source = JSON.parse(
  readFileSync(
    new URL("../docs/analysis/multiplayer-after-battle-home-results.json", import.meta.url),
    "utf8",
  ),
);
const matches = source
  .filter((batch) => batch.mapId === mapId)
  .flatMap((batch) => batch.games)
  .filter((entry) => entry.seed === seed && entry.order.join(",") === order.join(","));
if (matches.length !== 1 || matches[0].alternative === null)
  throw new Error("Нет одной подходящей развилки");
const map = loadRivalsMap(mapId);
let { returned: state } = recoverHomeBranch(map, loadDefaults(), matches[0]);
let decision = null;
for (let n = 0; n < 100000 && state.outcome === null && state.day <= day; n += 1) {
  const command =
    state.battle === null ? chooseMapCommand(state) : chooseBattleCommand(state.battle.state);
  if (!command) throw new Error("Нет команды");
  if (
    state.day === day &&
    state.currentPlayer === player &&
    state.battle === null &&
    command.type === "moveHero"
  ) {
    const hero = state.heroes.find((item) => item.id === command.heroId);
    if (!hero) throw new Error("Нет героя");
    const towns = state.objects.filter((object) => object.type === "town");
    const enemies = state.heroes.filter((item) => item.owner !== player);
    decision = {
      command,
      hero: {
        id: hero.id,
        x: hero.x,
        y: hero.y,
        movement: hero.movement,
        value: armyValue(state, hero.army),
      },
      towns: towns.map((town) => ({
        id: town.id,
        owner: town.owner,
        x: town.x,
        y: town.y,
        garrison: armyValue(state, town.garrison),
        heroPath: findOpponentPath(state, hero.id, town),
      })),
      enemies: enemies.map((enemy) => ({
        id: enemy.id,
        owner: enemy.owner,
        x: enemy.x,
        y: enemy.y,
        movement: enemy.movement,
        value: armyValue(state, enemy.army),
        townPaths: towns
          .filter((town) => town.owner === player)
          .map((town) => ({ townId: town.id, path: findOpponentPath(state, enemy.id, town) })),
      })),
    };
    break;
  }
  const applied = applyCommand(state, command);
  if (!applied.ok) throw new Error(applied.message);
  state = applied.state;
}
if (decision === null) throw new Error("Не найдена команда перемещения в указанный ход");
process.stdout.write(`${JSON.stringify({ mapId, seed, order, day, player, decision })}\n`);
