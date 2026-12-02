// Подробный поздний повтор одной ранее записанной альтернативы.
// node scripts/multiplayer-home-late-replay.mjs four-outposts 5 2,1,3,0 85
import { readFileSync } from "node:fs";
import { armyValue, playComputerGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { recoverHomeBranch } from "./multiplayer-home-replay-lib.mjs";

const [mapId, seedText, orderText, dayText, ...extra] = process.argv.slice(2);
const seed = Number(seedText);
const fromDay = Number(dayText);
const order = orderText?.split(",").map(Number);
if (
  !mapId ||
  !/^[a-z0-9-]+$/.test(mapId) ||
  !Number.isSafeInteger(seed) ||
  seed < 1 ||
  !Number.isSafeInteger(fromDay) ||
  fromDay < 1 ||
  !order ||
  extra.length
) {
  throw new Error("Укажите карту, сид, перестановку через запятую и первый день наблюдения.");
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
const entry = matches[0];
const map = loadRivalsMap(mapId);
const { returned } = recoverHomeBranch(map, loadDefaults(), entry);
const turns = [];
const battles = [];
const captures = [];
const hires = [];
let pending = null;
let byTime = false;
const game = playComputerGame(returned, map.daysLimit ?? 120, (state, events) => {
  for (const event of events) {
    if (event.type === "gameOver" && event.byTime === true) byTime = true;
    const day =
      event.type === "turnEnded" && events.some((e) => e.type === "dayStarted")
        ? state.day - 1
        : state.day;
    if (day < fromDay) continue;
    if (event.type === "battleStarted" && event.guardId === null) {
      const attacker = state.heroes.find((hero) => hero.id === event.heroId);
      const defender = state.heroes.find((hero) => hero.id === event.defenderHeroId);
      const town = state.objects.find(
        (object) => object.type === "town" && object.id === event.townId,
      );
      if (!attacker || state.battle === null) throw new Error("Нет данных начатого боя");
      pending = {
        day,
        attacker: attacker.owner,
        defender: defender?.owner ?? town?.owner ?? null,
        townId: event.townId,
        siege: state.battle.state.siege !== null,
        attackerValue: armyValue(state, attacker.army),
        defenderValue:
          (defender ? armyValue(state, defender.army) : 0) +
          (town ? armyValue(state, town.garrison) : 0),
      };
    }
    if (event.type === "battleFinished" && pending !== null) {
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
    if (event.type === "townCaptured")
      captures.push({
        day,
        townId: event.townId,
        owner: event.owner,
        previousOwner: event.previousOwner,
        fought: event.fought,
      });
    if (event.type === "heroHired") {
      const hero = state.heroes.find((item) => item.id === event.heroId);
      if (!hero) throw new Error("Нет нанятого героя");
      hires.push({
        day,
        owner: hero.owner,
        townId: event.townId,
        value: armyValue(state, event.army),
      });
    }
    if (event.type === "turnEnded") {
      const hero = state.heroes.find((item) => item.owner === event.player);
      turns.push({
        day,
        player: event.player,
        hero: hero
          ? {
              x: hero.x,
              y: hero.y,
              value: armyValue(state, hero.army),
              atOwnTown: state.objects.some(
                (town) =>
                  town.type === "town" &&
                  town.owner === hero.owner &&
                  town.x === hero.x &&
                  town.y === hero.y,
              ),
            }
          : null,
      });
    }
  }
});
if (
  game.problems.length ||
  game.state.outcome !== "victory" ||
  game.state.winner === null ||
  pending !== null
)
  throw new Error(`Партия не завершилась: ${JSON.stringify(game.problems)}`);
const result = { winner: game.state.winner, day: game.state.day, byTime };
if (JSON.stringify(result) !== JSON.stringify(entry.alternative))
  throw new Error("Исход не совпал с предыдущим исследованием");
process.stdout.write(
  `${JSON.stringify({ mapId, seed, order, fromDay, result, turns, battles, captures, hires })}\n`,
);
