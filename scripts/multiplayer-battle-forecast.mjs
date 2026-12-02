// Диагностика только первого боя; прогнозы используют отдельные фиксированные жребии.
// node scripts/multiplayer-battle-forecast.mjs four-outposts 1 6
import {
  applyCommand,
  armyValue,
  chooseBattleCommand,
  chooseMapCommand,
  createGame,
} from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides, permutations } from "./multiplayer-balance-lib.mjs";

const FORECAST_SEEDS = [0x12345678, 0x09abcdef, 0xc001d00d];
const BATTLE_COMMAND_LIMIT = 2000;
const OPENING_COMMAND_LIMIT = 20_000;
const [mapId, firstText = "1", countText = "6", ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  !mapId ||
  !/^[a-z0-9-]+$/.test(mapId) ||
  extra.length ||
  ![first, count, first + count].every((n) => Number.isSafeInteger(n) && n > 0)
) {
  throw new Error("Укажите карту, первый сид и число сидов.");
}
const map = loadRivalsMap(mapId);
if (map.players.length !== 3 && map.players.length !== 4)
  throw new Error("Нужна карта на 3–4 игроков.");
const content = loadDefaults();
const games = [];
const failures = [];

function finish(initial, attackerId) {
  let state = initial;
  for (let n = 0; state.battle !== null && n < BATTLE_COMMAND_LIMIT; n += 1) {
    const command = chooseBattleCommand(state.battle.state);
    if (command === undefined) throw new Error("Нет команды боя");
    const result = applyCommand(state, command);
    if (!result.ok) throw new Error(result.message);
    state = result.state;
  }
  if (state.battle !== null) throw new Error("Бой не окончен за лимит команд");
  const attacker = state.heroes.find((hero) => hero.id === attackerId);
  return attacker === undefined ? 0 : armyValue(state, attacker.army);
}
for (const order of permutations(map.players.map((_, index) => index))) {
  const arranged = assignSides(map, order);
  for (let seed = first; seed < first + count; seed += 1) {
    try {
      const created = createGame(arranged, seed, content);
      if (!created.ok) throw new Error(JSON.stringify(created.errors));
      let state = created.state;
      let found = false;
      for (
        let n = 0;
        n < OPENING_COMMAND_LIMIT && state.outcome === null && state.day <= (map.daysLimit ?? 120);
        n += 1
      ) {
        const command =
          state.battle === null ? chooseMapCommand(state) : chooseBattleCommand(state.battle.state);
        if (command === undefined) throw new Error("Нет команды");
        const applied = applyCommand(state, command);
        if (!applied.ok) throw new Error(applied.message);
        const start = applied.events.find(
          (event) =>
            event.type === "battleStarted" &&
            event.guardId === null &&
            event.defenderHeroId !== null,
        );
        if (start) {
          const attacker = state.heroes.find((hero) => hero.id === start.heroId);
          const defender = state.heroes.find((hero) => hero.id === start.defenderHeroId);
          if (!attacker || !defender || applied.state.battle === null)
            throw new Error("Нет участников боя");
          const forecasts = FORECAST_SEEDS.map((forecastSeed) => {
            const hypothetical = applyCommand({ ...state, rng: { s: forecastSeed } }, command);
            if (!hypothetical.ok || hypothetical.state.battle === null)
              throw new Error("Прогноз не начал бой");
            return finish(hypothetical.state, attacker.id);
          });
          games.push({
            seed,
            order,
            day: state.day,
            attacker: attacker.owner,
            defender: defender.owner,
            attackerValue: armyValue(state, attacker.army),
            defenderValue: armyValue(state, defender.army),
            actual: finish(applied.state, attacker.id),
            forecasts,
          });
          found = true;
          break;
        }
        state = applied.state;
      }
      if (!found) throw new Error("Первый бой героев не найден до предела");
    } catch (error) {
      failures.push({ seed, order, errors: [String(error)] });
    }
  }
}
process.stdout.write(
  `${JSON.stringify({ mapId, firstSeed: first, seedCount: count, forecastSeeds: FORECAST_SEEDS, games, failures })}\n`,
);
if (
  failures.length ||
  games.length !== count * permutations(map.players.map((_, index) => index)).length
)
  process.exitCode = 1;
