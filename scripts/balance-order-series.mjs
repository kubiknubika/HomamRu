// Изолированный эксперимент порядка ходов: две версии кода запускают ОДИНАКОВЫЕ состояния.
// node scripts/balance-order-series.mjs two-passes original 1 40 > normal.json
// node scripts/balance-order-series.mjs open-valley original 1 30 --guards > losses.json
// node scripts/balance-order-series.mjs open-valley original 1 30 --battles > battles.json
// Затем в отдельной копии с reversed-turn-order.patch повторить команду в reverse.json.
import { createHash } from "node:crypto";
import { armyValue, createGame, playComputerGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { BALANCE_MODES, balanceMap, balanceState } from "../packages/cli/src/balanceStudy.ts";

const [mapId = "four-corners", mode = "original", firstText = "1", countText = "40", option] =
  process.argv.slice(2);
const [firstSeed, count] = [firstText, countText].map(Number);
if (
  !/^[a-z0-9-]+$/.test(mapId) ||
  !BALANCE_MODES.includes(mode) ||
  (option !== undefined && option !== "--guards" && option !== "--battles") ||
  ![firstSeed, count, firstSeed + count].every(
    (number) => Number.isSafeInteger(number) && number > 0,
  )
) {
  throw new Error("Укажите карту, вариант, первый сид и число партий.");
}
const map = balanceMap(loadRivalsMap(mapId), mode);
const content = loadDefaults();
const games = [];
for (let seed = firstSeed; seed < firstSeed + count; seed += 1) {
  const created = createGame(map, seed, content);
  if (!created.ok) throw new Error(`Сид ${seed}: ${JSON.stringify(created.errors)}`);
  const initial = balanceState(created.state, mode);
  // Проверяем всё стартовое состояние, кроме позиции в очереди, которую эксперимент меняет.
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ ...initial, currentPlayer: 0 }))
    .digest("hex");
  let byTime = false;
  const guards = { battles: [0, 0], losses: [0, 0], firstHeroFight: null };
  const battles = [];
  let guardAttacker = null;
  let activeBattle = null;
  const game = playComputerGame(initial, 120, (state, events) => {
    for (const event of events) {
      if (event.type === "gameOver" && event.byTime === true) byTime = true;
      if (option === "--battles") {
        if (event.type === "battleStarted" && event.guardId === null) {
          if (state.battle === null || activeBattle !== null)
            throw new Error("Некорректное начало боя.");
          const attacker = state.heroes.find((hero) => hero.id === event.heroId)?.owner;
          if (attacker === undefined) throw new Error("Не найден нападающий герой.");
          activeBattle = {
            day: state.day,
            attacker,
            defenderHeroId: event.defenderHeroId,
            townId: event.townId,
            siege: state.battle.state.siege !== null,
          };
        }
        if (event.type === "battleFinished" && activeBattle !== null) {
          battles.push({
            ...activeBattle,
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
          activeBattle = null;
        }
      }
      if (option !== "--guards") continue;
      if (event.type === "battleStarted") {
        const attacker = state.heroes.find((hero) => hero.id === event.heroId)?.owner;
        if (attacker === undefined) throw new Error("Не найден нападающий герой.");
        guardAttacker = event.guardId === null ? null : attacker;
        if (guardAttacker !== null) guards.battles[guardAttacker] += 1;
        if (event.defenderHeroId !== null && guards.firstHeroFight === null) {
          guards.firstHeroFight = { attacker, day: state.day };
        }
      }
      if (event.type === "battleFinished" && guardAttacker !== null) {
        guards.losses[guardAttacker] += armyValue(
          state,
          event.heroLosses.map((loss) => ({ creature: loss.creature, count: loss.lost })),
        );
        guardAttacker = null;
      }
    }
  });
  if (game.problems.length > 0 || game.state.outcome === null || game.state.winner === null) {
    throw new Error(`Сид ${seed}: ${JSON.stringify(game.problems)}; партия не закончена.`);
  }
  const scores = [0, 1].map(
    (owner) =>
      game.state.heroes
        .filter((hero) => hero.owner === owner)
        .reduce((sum, hero) => sum + armyValue(game.state, hero.army), 0) +
      game.state.objects
        .filter((object) => object.type === "town" && object.owner === owner)
        .reduce((sum, town) => sum + armyValue(game.state, town.garrison), 0),
  );
  const assets = [0, 1].map(
    (owner) =>
      game.state.heroes.filter((hero) => hero.owner === owner).length +
      game.state.objects.filter((object) => object.type === "town" && object.owner === owner)
        .length,
  );
  games.push({
    seed,
    fingerprint,
    first: initial.currentPlayer,
    winner: game.state.winner,
    day: game.state.day,
    byTime,
    scores,
    assets,
    ...(option === "--guards" ? { guards } : {}),
    ...(option === "--battles" ? { battles } : {}),
  });
}
process.stdout.write(`${JSON.stringify({ mapId, mode, games })}\n`);
