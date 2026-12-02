// Повтор одной партии для расследования долгих циклов ИИ.
// node scripts/balance-replay.mjs original 4 100 120
// node scripts/balance-replay.mjs original 1 20 29 open-valley
// Вывод JSON Lines: состояние ПЕРЕД ходом на карте и важные события ПОСЛЕ команды.
import {
  applyCommand,
  armyValue,
  createGame,
  findPath,
  playComputerGame,
} from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { BALANCE_MODES, balanceMap, balanceState } from "../packages/cli/src/balanceStudy.ts";

const [
  mode = "original",
  seedText = "1",
  firstText = "1",
  lastText = "120",
  mapId = "four-corners",
] = process.argv.slice(2);
const [seed, first, last] = [seedText, firstText, lastText].map(Number);
if (
  !BALANCE_MODES.includes(mode) ||
  ![seed, first, last].every((n) => Number.isSafeInteger(n) && n > 0) ||
  first > last ||
  last > 120 ||
  !/^[a-z0-9-]+$/.test(mapId)
) {
  throw new Error("Укажите вариант, положительный сид, диапазон дней от 1 до 120 и карту.");
}

const created = createGame(balanceMap(loadRivalsMap(mapId), mode), seed, loadDefaults());
if (!created.ok) throw new Error(JSON.stringify(created.errors));
let state = balanceState(created.state, mode);
const game = playComputerGame(state, 120);
if (game.problems.length > 0 || game.state.outcome === null) {
  throw new Error(`Партия не завершена: ${JSON.stringify(game.problems)}`);
}

function townFor(player) {
  return state.objects.find((object) => object.type === "town" && object.owner === player);
}
function position(unit) {
  return unit === undefined ? null : [unit.x, unit.y];
}
function pathTo(hero, target) {
  if (hero === undefined || target === undefined) return null;
  const path = findPath(state, hero.id, target);
  return path.found ? { days: path.days, cost: path.cost, stepsToday: path.stepsToday } : null;
}
function print(record) {
  process.stdout.write(`${JSON.stringify(record)}\n`);
}

for (const command of game.commands) {
  const day = state.day;
  const onMap = state.battle === null;
  if (first <= day && day <= last && onMap && ["moveHero", "endTurn"].includes(command.type)) {
    const hero = state.heroes.find((candidate) => candidate.owner === state.currentPlayer);
    const enemy = state.heroes.find((candidate) => candidate.owner !== state.currentPlayer);
    const home = townFor(state.currentPlayer);
    const enemyTown = enemy === undefined ? undefined : townFor(enemy.owner);
    print({
      kind: "command",
      day,
      player: state.currentPlayer,
      command,
      hero:
        hero === undefined
          ? null
          : { position: position(hero), value: armyValue(state, hero.army) },
      enemy:
        enemy === undefined
          ? null
          : { position: position(enemy), value: armyValue(state, enemy.army) },
      home:
        home === undefined
          ? null
          : { position: position(home), garrison: armyValue(state, home.garrison) },
      enemyTown:
        enemyTown === undefined
          ? null
          : { position: position(enemyTown), garrison: armyValue(state, enemyTown.garrison) },
      heroToEnemy: pathTo(hero, enemy),
      heroToEnemyTown: pathTo(hero, enemyTown),
      // Текущий запас врага, без прогноза восстановления движения на следующий день.
      enemyToHome: pathTo(enemy, home),
    });
  }
  const result = applyCommand(state, command);
  if (!result.ok) throw new Error(`Повтор отклонил команду: ${JSON.stringify(result)}`);
  state = result.state;
  if (first <= day && day <= last) {
    for (const event of result.events) {
      if (
        ["battleStarted", "battleFinished", "heroDied", "townCaptured", "gameOver"].includes(
          event.type,
        )
      ) {
        print({ kind: "event", day, event });
      }
    }
  }
}
if (JSON.stringify(state) !== JSON.stringify(game.state))
  throw new Error("Повтор разошёлся с партией.");
print({
  kind: "result",
  mode,
  seed,
  mapId,
  day: state.day,
  outcome: state.outcome,
  winner: state.winner,
});
