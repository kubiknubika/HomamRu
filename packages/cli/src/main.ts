/**
 * Проигрывает сценарии из консоли и печатает ход игры.
 * Запуск из корня: pnpm run play — все сценарии; pnpm run play <файл> — один.
 * Файл .json считается дампом ошибки: партия из него повторяется и сверяется.
 * pnpm run play --autobattles [число] — сводка автобоёв (по умолчанию 1000);
 * pnpm run play --autobattle <сид> — один автобой целиком;
 * pnpm run play --sieges [число] — сводка осад двух компьютеров (по умолчанию 1000);
 * pnpm run play --siege <сид> — одна осада целиком;
 * pnpm run play --mages [число] — сводка «маг против не мага» на равных армиях (по умолчанию 1000);
 * pnpm run play --rivals [число] [карта] — сводка партий «компьютер против компьютера»
 * (по умолчанию 100 партий на карте test-rivals; карта — имя файла из data/maps без расширения);
 * pnpm run play --rival <сид> [карта] — одна такая партия целиком;
 * pnpm run play --balance-study <вариант> <число> <первый сид> [карта] — диагностика перекоса.
 */
import { readFileSync } from "node:fs";
import { isMapSpell } from "@homamru/core";
import type { SpellDefinition } from "@homamru/core";
import { resolve } from "node:path";
import { runAutoBattles, showAutoBattle } from "./autobattle.ts";
import { runMageDuels } from "./mages.ts";
import { runDump } from "./dump.ts";
import {
  listScenarioFiles,
  loadCreatures,
  loadDefaults,
  loadRivalsMap,
  runScenarioFile,
} from "./files.ts";
import { runComputerGames, showComputerGame } from "./rivals.ts";
import { BALANCE_MODES, runBalanceStudy } from "./balanceStudy.ts";
import type { BalanceMode } from "./balanceStudy.ts";
import type { ScenarioRun } from "./scenario.ts";

function print(text: string): void {
  process.stdout.write(`${text}\n`);
}

const DEFAULT_AUTO_BATTLES = 1000;
const DEFAULT_RIVAL_GAMES = 100;

function playFiles(args: readonly string[]): boolean {
  // pnpm запускает скрипт из папки пакета, а путь игрок пишет от папки, где стоит.
  const base = process.env["INIT_CWD"] ?? process.cwd();
  const files = args.length > 0 ? args.map((arg) => resolve(base, arg)) : listScenarioFiles();
  let failed = 0;
  for (const file of files) {
    const isDump = file.endsWith(".json");
    const run = isDump
      ? runDump(readFileSync(file, "utf8"), loadDefaults())
      : runScenarioFile(file);
    print(run.lines.join("\n"));
    print("");
    if (run.ok) {
      print(isDump ? "Итог: дамп воспроизведён." : "Итог: сценарий пройден.");
    } else {
      failed += 1;
      print(isDump ? "Итог: дамп НЕ воспроизведён." : "Итог: сценарий ПРОВАЛЕН.");
      for (const failure of run.failures) {
        print(`  - ${failure}`);
      }
    }
    print("=".repeat(60));
  }
  print(`Файлов: ${files.length}, провалено: ${failed}.`);
  return failed === 0;
}

function playAuto(run: ScenarioRun): boolean {
  print(run.lines.join("\n"));
  for (const failure of run.failures) {
    print(`  - ${failure}`);
  }
  return run.ok;
}

/** Заклинания для проверочных боёв: заклинания карты в бою не колдуются. */
function battleSpells(): SpellDefinition[] {
  return loadDefaults().spells.filter((spell) => !isMapSpell(spell));
}

function main(args: readonly string[]): boolean {
  const [mode, value, mapId, firstSeed, studyMapId] = args;
  if (mode === "--balance-study") {
    const variant = value ?? "original";
    const count = Number(mapId ?? 40);
    const seed = Number(firstSeed ?? 1);
    const studyMap = studyMapId ?? "four-corners";
    if (
      !BALANCE_MODES.some((candidate) => candidate === variant) ||
      !Number.isSafeInteger(count) ||
      count < 1 ||
      !Number.isSafeInteger(seed) ||
      seed < 1 ||
      !Number.isSafeInteger(seed + count) ||
      !/^[a-z0-9-]+$/.test(studyMap)
    ) {
      print(
        "Использование: --balance-study <вариант> <число партий> <первый сид> [карта]; варианты: " +
          BALANCE_MODES.join(", "),
      );
      return false;
    }
    return playAuto(
      runBalanceStudy(variant as BalanceMode, count, seed, loadRivalsMap(studyMap), loadDefaults()),
    );
  }
  if (mode === "--autobattles") {
    const count = value === undefined ? DEFAULT_AUTO_BATTLES : Number(value);
    return playAuto(runAutoBattles(count, loadCreatures(), "field", battleSpells()));
  }
  if (mode === "--autobattle") {
    return playAuto(showAutoBattle(Number(value ?? 1), loadCreatures(), "field", battleSpells()));
  }
  if (mode === "--sieges") {
    const count = value === undefined ? DEFAULT_AUTO_BATTLES : Number(value);
    return playAuto(runAutoBattles(count, loadCreatures(), "siege", battleSpells()));
  }
  if (mode === "--siege") {
    return playAuto(showAutoBattle(Number(value ?? 1), loadCreatures(), "siege", battleSpells()));
  }
  if (mode === "--mages") {
    const count = value === undefined ? DEFAULT_AUTO_BATTLES : Number(value);
    return playAuto(runMageDuels(count, loadCreatures(), battleSpells()));
  }
  if (mode === "--rivals") {
    const count = value === undefined ? DEFAULT_RIVAL_GAMES : Number(value);
    return playAuto(runComputerGames(count, loadRivalsMap(mapId), loadDefaults()));
  }
  if (mode === "--rival") {
    return playAuto(showComputerGame(Number(value ?? 1), loadRivalsMap(mapId), loadDefaults()));
  }
  return playFiles(args);
}

process.exitCode = main(process.argv.slice(2)) ? 0 : 1;
