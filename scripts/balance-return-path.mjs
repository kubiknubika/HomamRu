import {
  createGame,
  playComputerGame,
  findPath,
  armyValue,
  chooseMapCommand,
} from "../packages/core/src/index.ts";
import { BALANCE_MODES, balanceMap, balanceState } from "../packages/cli/src/balanceStudy.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
const m = process.argv[2] ?? "reverse-mines",
  seed = Number(process.argv[3] ?? 1);
if (!BALANCE_MODES.includes(m) || !Number.isSafeInteger(seed) || seed < 1)
  throw Error("Укажите вариант и положительный целый сид.");
const c = createGame(balanceMap(loadRivalsMap("four-corners"), m), seed, loadDefaults());
if (!c.ok) throw Error("map");
const game = playComputerGame(balanceState(c.state, m), 120, (s, events) => {
  if (
    events.some((e) => e.type === "turnEnded" && e.player === 1) &&
    events.some((e) => e.type === "dayStarted") &&
    s.day >= 56 &&
    s.day <= 60
  ) {
    const a = s.heroes.find((h) => h.owner === 0),
      b = s.heroes.find((h) => h.owner === 1),
      t = s.objects.find((o) => o.type === "town" && o.owner === 0);
    if (a === undefined || b === undefined || t === undefined) return;
    process.stdout.write(
      JSON.stringify({
        day: s.day,
        heroA: { x: a.x, y: a.y, movement: a.movement },
        heroB: { x: b.x, y: b.y, movement: b.movement },
        town: { x: t.x, y: t.y },
        apath: findPath(s, a.id, t),
        bpath: findPath(s, b.id, t),
        strength: [armyValue(s, a.army), armyValue(s, b.army), armyValue(s, t.garrison)],
        first: chooseMapCommand(s),
      }) + "\n",
    );
  }
});
process.stdout.write(`winner ${game.state.winner}\n`);
if (game.problems.length || game.state.outcome === null || game.state.winner === null)
  process.exitCode = 1;
