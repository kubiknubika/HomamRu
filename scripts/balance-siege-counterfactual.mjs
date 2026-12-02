// Только исследование: сравнивает первый бой героев с искусственным боем без укреплений.
// node scripts/balance-siege-counterfactual.mjs open-valley original 1 30
// Правила игры и сохранения не меняются. Результат без стен не предсказывает исход партии.
import { createHash } from "node:crypto";
import { applyCommand, createGame, playComputerGame } from "../packages/core/src/index.ts";
import { chooseBattleCommand } from "../packages/core/src/battle/ai.ts";
import { FORTIFICATIONS } from "../packages/core/src/battle/siege.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { BALANCE_MODES, balanceMap, balanceState } from "../packages/cli/src/balanceStudy.ts";

const [mapId = "open-valley", mode = "original", firstText = "1", countText = "1"] =
  process.argv.slice(2);
const [firstSeed, count] = [firstText, countText].map(Number);
if (
  !/^[a-z0-9-]+$/.test(mapId) ||
  !BALANCE_MODES.includes(mode) ||
  ![firstSeed, count, firstSeed + count].every(
    (number) => Number.isSafeInteger(number) && number > 0,
  )
) {
  throw new Error("Укажите карту, вариант, первый сид и число партий.");
}

// Ограничение диагностического боя, чтобы не зависнуть при ошибке будущей тактики.
const BATTLE_COMMAND_LIMIT = 10_000;
function summary(event) {
  return {
    outcome: event.outcome,
    heroLosses: event.heroLosses,
    defenderLosses: event.defenderLosses,
  };
}
function apply(state, command) {
  const result = applyCommand(state, command);
  if (!result.ok) throw new Error(`Команда ${command.type} отклонена: ${result.code}.`);
  return result;
}
function replayBattle(initial, commands) {
  let state = initial;
  for (const command of commands) {
    const result = apply(state, command);
    state = result.state;
    const finished = result.events.find((event) => event.type === "battleFinished");
    if (finished !== undefined) return summary(finished);
    if (state.battle === null) throw new Error("Бой закончился без события результата.");
  }
  throw new Error("В записи партии не найден конец боя.");
}
function alternateBattle(initial) {
  let state = initial;
  for (let step = 0; step < BATTLE_COMMAND_LIMIT; step += 1) {
    if (state.battle === null) throw new Error("Контрольный бой исчез до результата.");
    const command = chooseBattleCommand(state.battle.state);
    if (command === undefined) throw new Error("В контрольном бою нет команды.");
    const result = apply(state, command);
    state = result.state;
    const finished = result.events.find((event) => event.type === "battleFinished");
    if (finished !== undefined) return summary(finished);
  }
  throw new Error("Контрольный бой превысил предел команд.");
}
function compare(initial, game) {
  let state = initial;
  for (const [index, command] of game.commands.entries()) {
    const before = state;
    const result = apply(before, command);
    state = result.state;
    const fight = result.events.find(
      (event) => event.type === "battleStarted" && event.defenderHeroId !== null,
    );
    if (fight === undefined) continue;
    const details = { day: before.day, attacker: before.currentPlayer, townId: fight.townId };
    if (state.battle === null || state.battle.state.siege === null)
      return { kind: "not-siege", ...details };
    const town = before.objects.find(
      (object) => object.type === "town" && object.id === fight.townId,
    );
    if (town === undefined) throw new Error("Не найден город осады.");
    // Искусственное состояние только для одного боя; команда и всё остальное остаются теми же.
    const alternate = {
      ...before,
      objects: before.objects.map((object) =>
        object.id === town.id && object.type === "town"
          ? { ...object, buildings: object.buildings.filter((id) => !FORTIFICATIONS.includes(id)) }
          : object,
      ),
    };
    const hypothetical = apply(alternate, command);
    const alternateFight = hypothetical.events.find((event) => event.type === "battleStarted");
    if (
      hypothetical.state.battle === null ||
      hypothetical.state.battle.state.siege !== null ||
      alternateFight?.heroId !== fight.heroId ||
      alternateFight?.defenderHeroId !== fight.defenderHeroId ||
      alternateFight?.townId !== fight.townId
    ) {
      throw new Error("Не удалось создать тот же бой без укреплений.");
    }
    return {
      kind: "compared",
      ...details,
      actual: replayBattle(state, game.commands.slice(index + 1)),
      withoutFort: alternateBattle(hypothetical.state),
    };
  }
  return { kind: "no-hero-fight" };
}

const map = balanceMap(loadRivalsMap(mapId), mode);
const content = loadDefaults();
const games = [];
for (let seed = firstSeed; seed < firstSeed + count; seed += 1) {
  const created = createGame(map, seed, content);
  if (!created.ok) throw new Error(`Сид ${seed}: ${JSON.stringify(created.errors)}`);
  const initial = balanceState(created.state, mode);
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ ...initial, currentPlayer: 0 }))
    .digest("hex");
  const game = playComputerGame(initial, 120);
  if (game.problems.length > 0 || game.state.outcome === null || game.state.winner === null) {
    throw new Error(`Сид ${seed}: ${JSON.stringify(game.problems)}; партия не закончена.`);
  }
  games.push({
    seed,
    fingerprint,
    first: initial.currentPlayer,
    winner: game.state.winner,
    comparison: compare(initial, game),
  });
}
process.stdout.write(`${JSON.stringify({ mapId, mode, games })}\n`);
