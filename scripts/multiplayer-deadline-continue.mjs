// Обычное продолжение снимка, полученного скриптом multiplayer-deadline-trace.mjs.
// node scripts/multiplayer-deadline-continue.mjs < /tmp/snapshot.json
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { playComputerGame } from "../packages/core/src/index.ts";

if (process.argv.length !== 2) throw new Error("Снимок читается из стандартного ввода.");
const initial = JSON.parse(readFileSync(0, "utf8"));
if (initial.outcome !== null || !initial.map || !Number.isSafeInteger(initial.day))
  throw new Error("Нужно незавершённое состояние партии.");
let byTime = false;
const game = playComputerGame(initial, initial.map.daysLimit ?? 120, (_state, events) => {
  byTime ||= events.some((event) => event.type === "gameOver" && event.byTime === true);
});
if (game.problems.length || game.state.outcome !== "victory" || game.state.winner === null)
  throw new Error(`Продолжение не завершилось: ${JSON.stringify(game.problems)}`);
process.stdout.write(
  `${JSON.stringify({ result: { winner: game.state.winner, day: game.state.day, byTime }, finalFingerprint: createHash("sha256").update(JSON.stringify(game.state)).digest("hex"), commands: game.commands })}\n`,
);
