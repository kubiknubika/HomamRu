// Повтор сохранённых развилок: действия в оставшейся части хода и поздние срезы.
// node scripts/multiplayer-home-trace.mjs four-outposts 1 5
import { readFileSync } from "node:fs";
import { armyValue, playComputerGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { permutations } from "./multiplayer-balance-lib.mjs";
import { recoverHomeBranch } from "./multiplayer-home-replay-lib.mjs";

const [mapId, firstText, countText, ...extra] = process.argv.slice(2);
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
const source = JSON.parse(
  readFileSync(
    new URL("../docs/analysis/multiplayer-after-battle-home-results.json", import.meta.url),
    "utf8",
  ),
);
const saved = source
  .filter((batch) => batch.mapId === mapId)
  .flatMap((batch) => batch.games)
  .filter((entry) => entry.seed >= first && entry.seed < first + count);
const orders = permutations(map.players.map((_, i) => i));
const keys = new Set(saved.map((entry) => `${entry.seed}:${entry.order.join(",")}`));
if (saved.length !== count * orders.length || keys.size !== saved.length) {
  throw new Error("Нет полного набора уникальных сохранённых развилок.");
}
const content = loadDefaults();
const games = [];
const failures = [];

function position(state, heroId) {
  const hero = state.heroes.find((item) => item.id === heroId);
  if (!hero) return null;
  return {
    x: hero.x,
    y: hero.y,
    movement: hero.movement,
    atOwnTown: state.objects.some(
      (town) =>
        town.type === "town" && town.owner === hero.owner && town.x === hero.x && town.y === hero.y,
    ),
    value: armyValue(state, hero.army),
  };
}
function snapshot(state) {
  return state.players.map((player) => {
    const towns = state.objects.filter(
      (object) => object.type === "town" && object.owner === player.id,
    );
    const heroes = state.heroes.filter((hero) => hero.owner === player.id);
    return {
      eliminated: player.eliminated,
      towns: towns.length,
      heroes: heroes.length,
      gold: player.resources.gold,
      mines: state.objects.filter((object) => object.type === "mine" && object.owner === player.id)
        .length,
      army:
        heroes.reduce((sum, hero) => sum + armyValue(state, hero.army), 0) +
        towns.reduce((sum, town) => sum + armyValue(state, town.garrison), 0),
    };
  });
}
function trace(initial, firstBattle) {
  let byTime = false;
  let firstTurn = null;
  let steps = 0;
  let transferredValue = 0;
  let minesCaptured = 0;
  let lateBattles = 0;
  let lateCaptures = 0;
  const snapshots = [];
  const game = playComputerGame(initial, map.daysLimit ?? 120, (state, events) => {
    for (const event of events) {
      if (firstTurn === null) {
        if (event.type === "heroStepped" && event.heroId === firstBattle.heroId) steps += 1;
        if (event.type === "creaturesTransferred" && event.heroId === firstBattle.heroId) {
          transferredValue +=
            (event.from === "garrison" ? 1 : -1) *
            armyValue(state, [{ creature: event.creature, count: event.count }]);
        }
        if (event.type === "mineCaptured" && event.owner === firstBattle.attacker)
          minesCaptured += 1;
        if (event.type === "turnEnded" && event.player === firstBattle.attacker) {
          firstTurn = {
            position: position(state, firstBattle.heroId),
            steps,
            transferredValue,
            minesCaptured,
          };
        }
      }
      if (event.type === "dayStarted" && [8, 15, 29, 57, 85, 113].includes(event.day)) {
        snapshots.push({ day: event.day, players: snapshot(state) });
      }
      if (state.day >= 85 && event.type === "battleStarted" && event.guardId === null)
        lateBattles += 1;
      if (state.day >= 85 && event.type === "townCaptured") lateCaptures += 1;
      if (event.type === "gameOver" && event.byTime === true) byTime = true;
    }
  });
  if (game.problems.length || game.state.outcome !== "victory" || game.state.winner === null) {
    throw new Error(`Партия не завершилась: ${JSON.stringify(game.problems)}`);
  }
  return {
    result: { winner: game.state.winner, day: game.state.day, byTime },
    firstTurn,
    snapshots,
    lateBattles,
    lateCaptures,
  };
}
for (const entry of saved) {
  try {
    if (entry.alternative === null) {
      games.push({ seed: entry.seed, order: entry.order, applicable: false });
      continue;
    }
    const { state, returned, battle } = recoverHomeBranch(map, content, entry);
    const before = position(state, battle.heroId);
    const original = trace(state, battle);
    const after = position(returned, battle.heroId);
    const alternative = trace(returned, battle);
    if (
      JSON.stringify(original.result) !== JSON.stringify(entry.original) ||
      JSON.stringify(alternative.result) !== JSON.stringify(entry.alternative)
    )
      throw new Error("Исходы не совпали с предыдущим исследованием");
    games.push({
      seed: entry.seed,
      order: entry.order,
      applicable: true,
      firstBattle: battle,
      before,
      after,
      original,
      alternative,
    });
  } catch (error) {
    failures.push({ seed: entry.seed, order: entry.order, errors: [String(error)] });
  }
}
process.stdout.write(
  `${JSON.stringify({ mapId, firstSeed: first, seedCount: count, games, failures })}\n`,
);
if (failures.length || games.length !== saved.length) process.exitCode = 1;
