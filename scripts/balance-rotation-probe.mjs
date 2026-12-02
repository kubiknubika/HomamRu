// Найти первое расхождение двух партий при повороте карты на 180 градусов.
import {
  applyCommand,
  chooseBattleCommand,
  chooseMapCommand,
  createGame,
} from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { balanceMap } from "../packages/cli/src/balanceStudy.ts";

const [mapId = "two-passes", seedText = "1"] = process.argv.slice(2);
const seed = Number(seedText);
if (!/^[a-z0-9-]+$/.test(mapId) || !Number.isSafeInteger(seed) || seed < 1) {
  throw new Error("Укажите идентификатор карты и положительный сид.");
}
const map = loadRivalsMap(mapId);
const content = loadDefaults();
const normal = createGame(balanceMap(map, "original"), seed, content);
const rotated = createGame(balanceMap(map, "rotated"), seed, content);
if (!normal.ok || !rotated.ok) throw new Error("Карта не загрузилась.");
let original = normal.state;
let turned = rotated.state;
const width = original.map.width;
const height = original.map.height;

// Переводим обратно координаты героев и объектов; боевое поле не вращается вместе с картой.
function comparable(state, rotate) {
  const position = (value) => ({
    ...value,
    x: rotate ? width - 1 - value.x : value.x,
    y: rotate ? height - 1 - value.y : value.y,
  });
  return {
    day: state.day,
    currentPlayer: state.currentPlayer,
    rng: state.rng,
    players: state.players,
    heroes: state.heroes.map(position),
    objects: state.objects.map(position),
    battle: state.battle,
    outcome: state.outcome,
    winner: state.winner,
  };
}

function difference(a, b, path = "") {
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    return JSON.stringify(a) === JSON.stringify(b) ? null : { path, original: a, rotated: b };
  }
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const found = difference(a[key], b[key], `${path}/${key}`);
    if (found !== null) return found;
  }
  return null;
}

let divergence = difference(comparable(original, false), comparable(turned, true));
let comparedCommands = 0;
while (divergence === null && original.outcome === null && comparedCommands < 50_000) {
  const a =
    original.battle === null
      ? chooseMapCommand(original)
      : chooseBattleCommand(original.battle.state);
  const b =
    turned.battle === null ? chooseMapCommand(turned) : chooseBattleCommand(turned.battle.state);
  if (a === undefined || b === undefined) throw new Error("Для боя нет команды.");
  const before = original.heroes.map((hero) => ({
    id: hero.id,
    x: hero.x,
    y: hero.y,
    movement: hero.movement,
  }));
  const nextA = applyCommand(original, a);
  const nextB = applyCommand(turned, b);
  if (!nextA.ok || !nextB.ok) throw new Error("Команда отклонена.");
  comparedCommands += 1;
  const found = difference(comparable(nextA.state, false), comparable(nextB.state, true));
  if (found !== null)
    divergence = { day: original.day, before, command: a, rotatedCommand: b, difference: found };
  original = nextA.state;
  turned = nextB.state;
}
if (comparedCommands === 50_000) throw new Error("Превышен предел команд.");
process.stdout.write(`${JSON.stringify({ mapId, seed, comparedCommands, divergence }, null, 2)}\n`);
