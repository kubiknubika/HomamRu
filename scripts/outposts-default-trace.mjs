// Партийная диагностика ИИ в обычной расстановке застав: node scripts/outposts-default-trace.mjs 1 6
import { createHash } from "node:crypto";
import { armyValue, createGame, playComputerGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides } from "./multiplayer-balance-lib.mjs";

const [firstText, countText, ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  extra.length ||
  ![first, count, first + count - 1].every((x) => Number.isSafeInteger(x) && x > 0)
)
  throw new Error("Укажите первый сид и число сидов.");
const map = loadRivalsMap("four-outposts");
if (map.players.length !== 4) throw new Error("Нужна карта на четырёх игроков.");
const order = [0, 1, 2, 3],
  content = loadDefaults(),
  games = [],
  failures = [];
const hash = (state) => createHash("sha256").update(JSON.stringify(state)).digest("hex");
function snapshot(state) {
  return state.players.map((player) => {
    const heroes = state.heroes.filter((hero) => hero.owner === player.id);
    const towns = state.objects.filter(
      (object) => object.type === "town" && object.owner === player.id,
    );
    return {
      id: player.id,
      eliminated: player.eliminated,
      gold: player.resources.gold,
      mines: state.objects.filter((object) => object.type === "mine" && object.owner === player.id)
        .length,
      towns: towns.length,
      heroes: heroes.length,
      army:
        heroes.reduce((sum, hero) => sum + armyValue(state, hero.army), 0) +
        towns.reduce((sum, town) => sum + armyValue(state, town.garrison), 0),
    };
  });
}
for (let seed = first; seed < first + count; seed++) {
  try {
    const created = createGame(assignSides(map, order), seed, content);
    if (!created.ok) throw new Error(JSON.stringify(created.errors));
    const initialFingerprint = hash(created.state),
      eliminated = [],
      captures = [],
      hires = [],
      battles = [],
      snapshots = [];
    let byTime = false,
      pending = null;
    const game = playComputerGame(created.state, map.daysLimit ?? 120, (state, events) => {
      for (const event of events) {
        if (event.type === "battleStarted" && event.guardId === null) {
          const attacker = state.heroes.find((h) => h.id === event.heroId),
            defender = state.heroes.find((h) => h.id === event.defenderHeroId),
            town = state.objects.find((o) => o.type === "town" && o.id === event.townId);
          if (!attacker || (!defender && !town) || !state.battle || pending !== null)
            throw new Error("Нет участников боя или предыдущий бой не завершился.");
          pending = {
            day: state.day,
            attacker: attacker.owner,
            defender: defender?.owner ?? town.owner,
            siege: state.battle.state.siege !== null,
          };
        }
        if (event.type === "battleFinished" && pending !== null) {
          battles.push({ ...pending, outcome: event.outcome });
          pending = null;
        }
        if (event.type === "playerEliminated") eliminated.push({ day: state.day, ...event });
        if (event.type === "townCaptured") captures.push({ day: state.day, ...event });
        if (event.type === "heroHired") {
          const hero = state.heroes.find((h) => h.id === event.heroId);
          if (!hero) throw new Error("Нет нанятого героя.");
          hires.push({ day: state.day, owner: hero.owner, heroId: event.heroId, cost: event.cost });
        }
        if (event.type === "dayStarted" && [8, 15, 29].includes(event.day))
          snapshots.push({ day: event.day, players: snapshot(state) });
        if (event.type === "gameOver" && event.byTime === true) byTime = true;
      }
    });
    if (
      game.problems.length ||
      game.state.outcome !== "victory" ||
      game.state.winner === null ||
      pending !== null
    )
      throw new Error(`Партия не завершилась: ${JSON.stringify(game.problems)}`);
    games.push({
      seed,
      order,
      winner: game.state.winner,
      day: game.state.day,
      byTime,
      initialFingerprint,
      finalFingerprint: hash(game.state),
      eliminated,
      captures,
      hires,
      battles,
      snapshots,
    });
  } catch (error) {
    failures.push({ seed, error: String(error) });
  }
}
process.stdout.write(
  `${JSON.stringify({ mapId: "four-outposts", firstSeed: first, seedCount: count, order, games, failures }, null, 2)}\n`,
);
if (failures.length || games.length !== count) process.exitCode = 1;
