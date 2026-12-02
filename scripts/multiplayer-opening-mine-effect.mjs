// Повтор сохранённых развилок до конца дня 4 и проверка, что до продолжения изменены только
// владелец выбранной шахты и оставшееся движение героя.
// node scripts/multiplayer-opening-mine-effect.mjs four-outposts > /tmp/mine-effect.json
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  applyCommand,
  chooseBattleCommand,
  chooseMapCommand,
  createGame,
} from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides } from "./multiplayer-balance-lib.mjs";
import { mineRoundTrip } from "./multiplayer-opening-mine-lib.mjs";
import { traceOpening } from "./multiplayer-opening-lib.mjs";

const [mapId, ...extra] = process.argv.slice(2);
if (!mapId || extra.length || !["four-outposts", "three-frontiers"].includes(mapId))
  throw new Error("Укажите карту исследования.");
const batches = JSON.parse(
  readFileSync(
    new URL("../docs/analysis/multiplayer-opening-mine-results.json", import.meta.url),
    "utf8",
  ),
);
const entries = batches.filter((batch) => batch.mapId === mapId).flatMap((batch) => batch.games);
const map = loadRivalsMap(mapId);
const content = loadDefaults();
const games = [];
for (const entry of entries.filter((item) => item.alternative !== null)) {
  const created = createGame(assignSides(map, entry.order), entry.seed, content);
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  let state = created.state;
  let reached = false;
  for (let i = 0; i < 100000 && state.day <= 3 && state.outcome === null; i++) {
    const command =
      state.battle === null ? chooseMapCommand(state) : chooseBattleCommand(state.battle.state);
    if (!command) throw new Error("Нет команды");
    if (state.day === 3 && state.currentPlayer === 0 && command.type === "endTurn") {
      reached = true;
      break;
    }
    const result = applyCommand(state, command);
    if (!result.ok) throw new Error(result.message);
    state = result.state;
  }
  if (
    !reached ||
    createHash("sha256").update(JSON.stringify(state)).digest("hex") !== entry.fingerprint
  )
    throw new Error("Снимок развилки не совпал");
  const branch = mineRoundTrip(state);
  if (!branch) throw new Error("Пропала доступная развилка");
  const { state: returned, ...commands } = branch;
  if (JSON.stringify(commands) !== JSON.stringify(entry.commands))
    throw new Error("Команды развилки не совпали");
  const firstHero = state.heroes.find((hero) => hero.owner === 0);
  if (!firstHero) throw new Error("Нет героя");
  const normalized = {
    ...returned,
    heroes: returned.heroes.map((hero) =>
      hero.id === firstHero.id ? { ...hero, movement: firstHero.movement } : hero,
    ),
    objects: returned.objects.map((object) =>
      object.id === commands.mine ? { ...object, owner: null } : object,
    ),
  };
  if (JSON.stringify(normalized) !== JSON.stringify(state))
    throw new Error("Развилка изменила что-то ещё");
  const rows = [state, returned].map((position) => {
    const replay = traceOpening(position, 4);
    const day = replay.days.find((item) => item.day === 4);
    const mine = replay.state.objects.find((item) => item.id === commands.mine);
    if (!day || mine?.type !== "mine") throw new Error("Нет среза дня 4 или шахты");
    return { targetOwner: mine.owner, players: day.players };
  });
  games.push({
    seed: entry.seed,
    order: entry.order,
    mine: commands.mine,
    ordinary: rows[0],
    alternative: rows[1],
  });
}
process.stdout.write(`${JSON.stringify({ mapId, games })}\n`);
