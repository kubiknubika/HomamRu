// Разовый контрфакт: после первой победы нападающий идёт в свой город, затем обычный ИИ.
// node scripts/multiplayer-after-battle-home.mjs four-outposts 1 6
import {
  applyCommand,
  chooseMapCommand,
  createGame,
  playComputerGame,
} from "../packages/core/src/index.ts";
import { findOpponentPath } from "../packages/core/src/pathfinding.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations } from "./multiplayer-balance-lib.mjs";

const [mapId, firstText = "1", countText = "6", ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  !mapId ||
  !/^[a-z0-9-]+$/.test(mapId) ||
  extra.length ||
  ![first, count, first + count - 1].every((n) => Number.isSafeInteger(n) && n > 0)
) {
  throw new Error("Укажите карту, первый сид и число сидов.");
}
const map = loadRivalsMap(mapId);
if (map.players.length !== 3 && map.players.length !== 4)
  throw new Error("Нужна карта на 3–4 игроков.");
const content = loadDefaults();
const orders = permutations(map.players.map((_, i) => i));
const games = [];
const failures = [];

function run(state, initialEvents = []) {
  let byTime = initialEvents.some((event) => event.type === "gameOver" && event.byTime === true);
  const game = playComputerGame(state, map.daysLimit ?? 120, (_state, events) => {
    byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
  });
  if (game.problems.length || game.state.outcome !== "victory" || game.state.winner === null) {
    throw new Error(
      `Партия не завершилась: день ${game.state.day}, ${JSON.stringify(game.problems)}`,
    );
  }
  return { game, result: { winner: game.state.winner, day: game.state.day, byTime } };
}

// Только законный путь целиком за остаток хода, без другого боя; иначе не вмешиваемся.
function homeMove(state, heroId, owner) {
  const hero = state.heroes.find((item) => item.id === heroId && item.owner === owner);
  if (state.outcome !== null || !hero || state.currentPlayer !== owner) return null;
  const towns = state.objects.filter((item) => item.type === "town" && item.owner === owner);
  if (towns.some((town) => town.x === hero.x && town.y === hero.y)) return null;
  const targets = towns
    .flatMap((town) => {
      const path = findOpponentPath(state, hero.id, town);
      return path.found && path.steps.length > 0 && path.stepsToday === path.steps.length
        ? [{ town, path }]
        : [];
    })
    .toSorted((a, b) => a.path.cost - b.path.cost || a.town.x - b.town.x || a.town.y - b.town.y);
  for (const { town, path } of targets) {
    const command = { type: "moveHero", player: owner, heroId: hero.id, path: path.steps };
    const applied = applyCommand(state, command);
    if (!applied.ok || applied.state.battle !== null) continue;
    const arrived = applied.state.heroes.find((item) => item.id === hero.id);
    if (arrived?.x === town.x && arrived.y === town.y)
      return { command, applied, town: { x: town.x, y: town.y } };
  }
  return null;
}

for (const order of orders) {
  const arranged = assignSides(map, order);
  for (let seed = first; seed < first + count; seed += 1) {
    try {
      const created = createGame(arranged, seed, content);
      if (!created.ok) throw new Error(JSON.stringify(created.errors));
      const original = run(created.state);
      let state = created.state;
      let firstBattle = null;
      let branch = null;
      for (const command of original.game.commands) {
        const applied = applyCommand(state, command);
        if (!applied.ok) throw new Error(`Повтор отклонил команду: ${applied.message}`);
        const start = applied.events.find(
          (event) =>
            event.type === "battleStarted" &&
            event.guardId === null &&
            event.defenderHeroId !== null,
        );
        if (start && firstBattle === null) {
          const attacker = state.heroes.find((hero) => hero.id === start.heroId);
          const defender = state.heroes.find((hero) => hero.id === start.defenderHeroId);
          if (!attacker || !defender) throw new Error("Нет участников боя");
          firstBattle = {
            day: state.day,
            attacker: attacker.owner,
            defender: defender.owner,
            heroId: attacker.id,
          };
        }
        if (firstBattle && applied.events.some((event) => event.type === "battleFinished")) {
          state = applied.state;
          branch = homeMove(state, firstBattle.heroId, firstBattle.attacker);
          break;
        }
        state = applied.state;
      }
      if (!firstBattle) throw new Error("Первого боя героев нет");
      if (!branch) {
        games.push({ seed, order, firstBattle, original: original.result, alternative: null });
        continue;
      }
      const ordinary = chooseMapCommand(state);
      const changed = run(branch.applied.state, branch.applied.events);
      games.push({
        seed,
        order,
        firstBattle,
        original: original.result,
        alternative: changed.result,
        home: branch.town,
        command: branch.command,
        ordinary,
      });
    } catch (error) {
      failures.push({ seed, order, errors: [String(error)] });
    }
  }
}
process.stdout.write(
  `${JSON.stringify({ mapId, firstSeed: first, seedCount: count, games, failures })}\n`,
);
if (failures.length || games.length !== count * orders.length) process.exitCode = 1;
