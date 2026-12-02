// Контрольный набор симметричных карт. Результаты не скрываются при неуспехе одной карты.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { controlImbalance } from "./balance-order-assessment.mjs";

const study = fileURLToPath(new URL("./balance-order-study.mjs", import.meta.url));
const series = fileURLToPath(new URL("./balance-order-series.mjs", import.meta.url));
const maps = ["two-passes", "open-valley", "long-detour", "four-corners"];
const [mode] = process.argv.slice(2);
if (mode !== undefined && mode !== "--balanced") throw new Error("Неизвестный параметр.");
let failed = false;
for (const map of maps) {
  process.stdout.write(`\n=== ${map} ===\n`);
  const result = spawnSync(process.execPath, [study, map, "1", "60", mode ?? "--strict"], {
    stdio: "inherit",
  });
  if (result.error) {
    process.stderr.write(`${result.error.message}\n`);
  }
  if (result.status !== 0) failed = true;
}
// Несимметричная карта не участвует в оценке сторон, но служит контролем регрессии.
process.stdout.write("\n=== test-rivals: контроль прежнего результата ===\n");
const control = spawnSync(process.execPath, [series, "test-rivals", "original", "1", "120"], {
  encoding: "utf8",
  maxBuffer: 50_000_000,
});
if (control.status !== 0) {
  failed = true;
  process.stderr.write(`${control.error?.message ?? control.stderr}\n`);
} else {
  const games = JSON.parse(control.stdout).games;
  const wins = [0, 0];
  for (const game of games) wins[game.winner] += 1;
  const imbalance = controlImbalance(wins);
  process.stdout.write(`${JSON.stringify({ wins, games: games.length, imbalance })}\n`);
  if (games.length !== 120 || imbalance) failed = true;
}
if (failed) {
  process.stderr.write("Проверка баланса не пройдена.\n");
  process.exitCode = 1;
} else {
  process.stdout.write(
    mode === "--balanced"
      ? "Грубый перекос сторон и очереди в этих сериях не обнаружен.\n"
      : "Грубый перекос сторон в этих сериях не обнаружен; перекос очереди оценивается отдельно.\n",
  );
}
