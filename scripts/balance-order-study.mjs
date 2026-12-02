// Полная проверка очереди и сторон в изолированной копии; игровые правила не меняются.
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadRivalsMap } from "../packages/cli/src/files.ts";
import { rotationSymmetryProblems } from "./balance-map-symmetry.mjs";
import { assessBalance } from "./balance-order-assessment.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const [mapId = "two-passes", firstSeed = "1", count = "60", strict] = process.argv.slice(2);
if (strict !== undefined && strict !== "--strict" && strict !== "--balanced") {
  throw new Error("Неизвестный параметр.");
}
if (strict !== undefined && (!Number.isSafeInteger(Number(count)) || Number(count) < 30)) {
  throw new Error("Для оценки перекоса нужны не менее 30 сидов.");
}
if (!/^[a-z0-9-]+$/.test(mapId)) throw new Error("Укажите идентификатор карты.");
const symmetryProblems = rotationSymmetryProblems(loadRivalsMap(mapId));
if (strict !== undefined && symmetryProblems.length > 0) {
  throw new Error(`Карта несимметрична; оценка сторон неприменима: ${symmetryProblems.join(" ")}`);
}
const work = mkdtempSync(join(tmpdir(), "homam-order-study-"));
const copy = join(work, "copy");

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", maxBuffer: 50_000_000 });
  if (result.error || result.status !== 0) {
    throw new Error(`${command}: ${result.error?.message ?? result.stderr ?? "ошибка"}`);
  }
  return result.stdout;
}

try {
  // Симлинки пакетов должны вести в копию, не в исходное ядро.
  for (const path of ["packages/core", "packages/data", "packages/cli", "data", "scripts"]) {
    cpSync(join(root, path), join(copy, path), { recursive: true, verbatimSymlinks: true });
  }
  symlinkSync(resolve(root, "node_modules"), join(copy, "node_modules"), "dir");
  const patch = join(root, "docs/experiments/balance/reversed-turn-order.patch");
  run("git", ["apply", "--check", patch], copy);
  run("git", ["apply", patch], copy);
  const files = {};
  for (const mode of ["original", "swapped"]) {
    for (const [order, cwd] of [
      ["normal", root],
      ["reversed", copy],
    ]) {
      const result = run(
        process.execPath,
        ["scripts/balance-order-series.mjs", mapId, mode, firstSeed, count],
        cwd,
      );
      const path = join(work, `${mode}-${order}.json`);
      writeFileSync(path, result);
      files[`${mode}-${order}`] = path;
    }
  }
  const comparisons = {};
  for (const mode of ["original", "swapped"]) {
    comparisons[mode] = JSON.parse(
      run(
        process.execPath,
        ["scripts/balance-order-compare.mjs", files[`${mode}-normal`], files[`${mode}-reversed`]],
        root,
      ),
    );
  }
  // A — сторона, где исходно игрок 1; после swapped там находится игрок 2.
  const sideWins = [0, 0];
  for (const mode of ["original", "swapped"]) {
    for (const order of ["normal", "reversed"]) {
      const series = JSON.parse(readFileSync(files[`${mode}-${order}`], "utf8"));
      for (const game of series.games) {
        const side = mode === "original" ? game.winner : 1 - game.winner;
        sideWins[side] += 1;
      }
    }
  }
  // Сравниваем шансы ходящего первым, когда он начинает на стороне A или B.
  // Это также обнаруживает перекос, скрытый в общей сумме побед сторон.
  const firstWinsByStartingSide = [
    comparisons.original.normal.wins[0] + comparisons.swapped.reversed.wins[1],
    comparisons.swapped.normal.wins[0] + comparisons.original.reversed.wins[1],
  ];
  // Пороги — диагностический сторож грубого перекоса, не доказательство баланса.
  const assessment = assessBalance(sideWins, firstWinsByStartingSide, symmetryProblems);
  process.stdout.write(`${JSON.stringify({ mapId, comparisons, assessment }, null, 2)}\n`);
  if (
    strict !== undefined &&
    (assessment.imbalance || (strict === "--balanced" && assessment.turnImbalance))
  ) {
    process.exitCode = 1;
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
