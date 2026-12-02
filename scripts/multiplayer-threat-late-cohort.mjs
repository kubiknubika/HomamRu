// Повторить состояние перед первым ходом на карте дня 85 и доиграть текущим ИИ.
// node scripts/multiplayer-threat-late-cohort.mjs < /tmp/threat-cohort.json
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { applyCommand, createGame, playComputerGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { assignSides } from "./multiplayer-balance-lib.mjs";

if (process.argv.length !== 2) throw new Error("Трассы читаются из стандартного ввода.");
const data = JSON.parse(readFileSync(0, "utf8"));
if (!Array.isArray(data.candidate) || data.candidate.length === 0)
  throw new Error("Нет опытных трасс.");
const hash = (state) => createHash("sha256").update(JSON.stringify(state)).digest("hex");
const seen = new Set();
const games = [];
for (const trace of data.candidate) {
  const key = `${trace.mapId}:${trace.seed}:${trace.order.join(",")}`;
  if (seen.has(key)) throw new Error(`Повторная партия: ${key}`);
  seen.add(key);
  if (!trace.result.byTime || trace.result.day !== 121)
    throw new Error(`Нет исхода по сроку: ${key}`);
  const index = trace.commands.findIndex((entry) => entry.day === 85 && entry.onMap);
  if (index < 0) throw new Error(`Нет команды дня 85: ${key}`);
  const map = loadRivalsMap(trace.mapId);
  const created = createGame(assignSides(map, trace.order), trace.seed, loadDefaults());
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  let state = created.state;
  if (hash(state) !== trace.initialFingerprint) throw new Error(`Не совпадает начало: ${key}`);
  for (let i = 0; i < index; i += 1) {
    const entry = trace.commands[i];
    if (
      entry.day !== state.day ||
      entry.player !== state.currentPlayer ||
      entry.onMap !== (state.battle === null)
    )
      throw new Error(`Не совпадает позиция команды ${i}: ${key}`);
    const applied = applyCommand(state, entry.command);
    if (!applied.ok) throw new Error(`Ошибка команды ${i}: ${key}: ${applied.message}`);
    state = applied.state;
  }
  const start = trace.commands[index];
  const fingerprint = hash(state);
  if (
    fingerprint !== start.before ||
    state.day !== 85 ||
    state.battle !== null ||
    state.currentPlayer !== start.player
  )
    throw new Error(`Не совпадает снимок: ${key}`);
  const living = state.players.filter((player) => !player.eliminated).map((player) => player.id);
  let byTime = false;
  const game = playComputerGame(state, map.daysLimit ?? 120, (_state, events) => {
    byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
  });
  if (game.problems.length || game.state.outcome !== "victory" || game.state.winner === null)
    throw new Error(`Не завершилось продолжение: ${key} ${JSON.stringify(game.problems)}`);
  const expected = trace.commands.slice(index).map((entry) => entry.command);
  const sameCommands = JSON.stringify(game.commands) === JSON.stringify(expected);
  const finalFingerprint = hash(game.state);
  games.push({
    mapId: trace.mapId,
    seed: trace.seed,
    order: trace.order,
    index,
    fingerprint,
    living,
    heroOwners: state.heroes.map((hero) => hero.owner),
    commandCount: game.commands.length,
    sameCommands,
    sameFinalState: finalFingerprint === trace.finalFingerprint,
    finalFingerprint,
    result: { winner: game.state.winner, day: game.state.day, byTime },
  });
}
process.stdout.write(`${JSON.stringify({ startDay: 85, games }, null, 2)}\n`);
