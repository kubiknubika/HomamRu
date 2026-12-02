// Диагностика реальных событий: node scripts/multiplayer-encounters.mjs four-outposts 1 30
import { armyValue, createGame, playComputerGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations } from "./multiplayer-balance-lib.mjs";

const [mapId, firstText = "1", countText = "30", ...extra] = process.argv.slice(2);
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
const orders = permutations(map.players.map((_, index) => index));
const games = [];
const failures = [];
function snapshot(state) {
  return state.players.map((player) => {
    const hero = state.heroes.find((item) => item.owner === player.id);
    const towns = state.objects.filter((item) => item.type === "town" && item.owner === player.id);
    return {
      eliminated: player.eliminated,
      gold: player.resources.gold,
      mines: state.objects.filter((item) => item.type === "mine" && item.owner === player.id)
        .length,
      towns: towns.length,
      hero: hero ? { x: hero.x, y: hero.y, value: armyValue(state, hero.army) } : null,
      garrison: towns.reduce((total, town) => total + armyValue(state, town.garrison), 0),
    };
  });
}
for (const order of orders) {
  const arranged = assignSides(map, order);
  for (let seed = first; seed < first + count; seed += 1) {
    try {
      const created = createGame(arranged, seed, content);
      if (!created.ok) throw new Error(JSON.stringify(created.errors));
      const battles = [];
      const captures = [];
      const eliminated = [];
      const hired = [];
      const snapshots = [];
      let pending = null;
      let byTime = false;
      const game = playComputerGame(created.state, map.daysLimit ?? 120, (state, events) => {
        for (const event of events) {
          if (event.type === "dayStarted" && [8, 15, 29].includes(event.day)) {
            snapshots.push({ day: event.day, players: snapshot(state) });
          }
          if (event.type === "battleStarted") {
            if (pending !== null || state.battle === null)
              throw new Error("Неожиданное начало боя");
            const attacker = state.heroes.find((hero) => hero.id === event.heroId);
            const defender = state.heroes.find((hero) => hero.id === event.defenderHeroId);
            const town = state.objects.find(
              (object) => object.type === "town" && object.id === event.townId,
            );
            if (attacker === undefined) throw new Error("Не найден нападающий");
            pending = {
              day: state.day,
              attacker: attacker.owner,
              defender: defender?.owner ?? town?.owner ?? null,
              guard: event.guardId !== null,
              siege: state.battle.state.siege !== null,
              attackerValue: armyValue(state, attacker.army),
              defenderValue:
                (defender ? armyValue(state, defender.army) : 0) +
                (town ? armyValue(state, town.garrison) : 0),
            };
          }
          if (event.type === "battleFinished") {
            if (pending === null) throw new Error("Неожиданное окончание боя");
            battles.push({
              ...pending,
              outcome: event.outcome,
              attackerLoss: armyValue(
                state,
                event.heroLosses.map((loss) => ({ creature: loss.creature, count: loss.lost })),
              ),
              defenderLoss: armyValue(
                state,
                event.defenderLosses.map((loss) => ({ creature: loss.creature, count: loss.lost })),
              ),
            });
            pending = null;
          }
          if (event.type === "heroHired") {
            const hero = state.heroes.find((item) => item.id === event.heroId);
            if (hero === undefined) throw new Error("Не найден нанятый герой");
            hired.push({
              day: state.day,
              owner: hero.owner,
              army: armyValue(state, event.army),
              cost: event.cost,
            });
          }
          if (event.type === "townCaptured") captures.push({ day: state.day, ...event });
          if (event.type === "playerEliminated") eliminated.push({ day: state.day, ...event });
          if (event.type === "gameOver" && event.byTime === true) byTime = true;
        }
      });
      if (
        game.problems.length > 0 ||
        game.state.outcome !== "victory" ||
        game.state.winner === null ||
        pending !== null
      ) {
        failures.push({
          seed,
          order,
          errors: game.problems,
          outcome: game.state.outcome,
          day: game.state.day,
        });
      } else {
        games.push({
          seed,
          order,
          winner: game.state.winner,
          day: game.state.day,
          byTime,
          battles,
          captures,
          eliminated,
          hired,
          snapshots,
        });
      }
    } catch (error) {
      failures.push({ seed, order, errors: [String(error)] });
    }
  }
}
process.stdout.write(
  `${JSON.stringify({ mapId, firstSeed: first, seedCount: count, permutations: orders.length, games, failures })}\n`,
);
if (failures.length > 0 || games.length !== count * orders.length) process.exitCode = 1;
