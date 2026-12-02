// Контрфакт: вместо первой атаки на игрока атакующий один раз заканчивает свой ход.
// Это не новая стратегия: после замены обе партии доигрывает обычный ИИ.
import { applyCommand, createGame, playComputerGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations } from "./multiplayer-balance-lib.mjs";

const [mapId, firstText = "1", countText = "10", ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  !mapId ||
  !/^[a-z0-9-]+$/.test(mapId) ||
  extra.length > 0 ||
  ![first, count, first + count - 1].every((value) => Number.isSafeInteger(value) && value > 0)
)
  throw new Error("Укажите карту, первый сид и число сидов.");
const map = loadRivalsMap(mapId);
if (map.players.length !== 3 && map.players.length !== 4)
  throw new Error("Нужна карта на 3–4 игроков.");
const content = loadDefaults();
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
for (const order of permutations(map.players.map((_, index) => index))) {
  const arranged = assignSides(map, order);
  for (let seed = first; seed < first + count; seed += 1) {
    try {
      const created = createGame(arranged, seed, content);
      if (!created.ok) throw new Error(JSON.stringify(created.errors));
      const original = run(created.state);
      let before = created.state;
      let firstBattle = null;
      let branch = null;
      for (const command of original.game.commands) {
        const applied = applyCommand(before, command);
        if (!applied.ok) throw new Error(`Повтор отклонил команду: ${applied.message}`);
        const start = applied.events.find(
          (event) => event.type === "battleStarted" && event.guardId === null,
        );
        if (start) {
          const attacker = before.heroes.find((hero) => hero.id === start.heroId);
          const defender = before.heroes.find((hero) => hero.id === start.defenderHeroId);
          const town = before.objects.find(
            (object) => object.type === "town" && object.id === start.townId,
          );
          if (!attacker || command.type !== "moveHero")
            throw new Error("Не найден нападающий или команда");
          firstBattle = {
            day: before.day,
            attacker: attacker.owner,
            defender: defender?.owner ?? town?.owner ?? null,
          };
          branch = applyCommand(before, { type: "endTurn", player: attacker.owner });
          if (!branch.ok) throw new Error(`Конец хода отклонён: ${branch.message}`);
          break;
        }
        before = applied.state;
      }
      if (!firstBattle || !branch) throw new Error("Первого боя между игроками нет");
      const changed = run(branch.state, branch.events);
      games.push({ seed, order, firstBattle, original: original.result, skipped: changed.result });
    } catch (error) {
      failures.push({ seed, order, errors: [String(error)] });
    }
  }
}
process.stdout.write(
  `${JSON.stringify({ mapId, firstSeed: first, seedCount: count, games, failures })}\n`,
);
if (
  failures.length ||
  games.length !== count * permutations(map.players.map((_, index) => index)).length
)
  process.exitCode = 1;
