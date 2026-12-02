import { createGame, playComputerGame, armyValue, findPath } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { BALANCE_MODES, balanceState, balanceMap } from "../packages/cli/src/balanceStudy.ts";
const mode = process.argv[2] ?? "original";
const count = Number(process.argv[3] ?? 40);
const start = Number(process.argv[4] ?? 1);
const content = loadDefaults();
if (
  !BALANCE_MODES.includes(mode) ||
  !Number.isSafeInteger(count) ||
  count < 1 ||
  !Number.isSafeInteger(start) ||
  start < 1 ||
  !Number.isSafeInteger(start + count - 1)
)
  throw Error("Укажите вариант, количество и первый сид.");
const results = [];
for (let seed = start; seed < start + count; seed++) {
  const r = createGame(balanceMap(loadRivalsMap("four-corners"), mode), seed, content);
  if (!r.ok) throw Error("map");
  let firstCapture = null,
    firstHeroFight = null,
    firstSiege = null;
  const game = playComputerGame(balanceState(r.state, mode), 120, (s, events) => {
    for (const e of events) {
      if (e.type === "battleStarted") {
        const attacker = s.heroes.find((h) => h.id === e.heroId);
        if (e.defenderHeroId && !firstHeroFight)
          firstHeroFight = { day: s.day, attacker: attacker?.owner };
        if (e.townId && !firstSiege) {
          const town = s.objects.find((o) => o.type === "town" && o.id === e.townId),
            homeHero = s.heroes.find((h) => h.owner === town?.owner);
          const path = homeHero && town ? findPath(s, homeHero.id, town) : undefined;
          firstSiege = {
            day: s.day,
            attacker: attacker?.owner,
            defender: town?.owner,
            homeHeroAbsent: !e.defenderHeroId,
            homeDays: path?.found ? path.days : null,
            heroVal: homeHero ? armyValue(s, homeHero.army) : 0,
            garrison: town?.type === "town" ? armyValue(s, town.garrison) : 0,
            attackerVal: attacker ? armyValue(s, attacker.army) : 0,
          };
        }
      }
      if (e.type === "townCaptured" && !firstCapture)
        firstCapture = {
          day: s.day,
          owner: e.owner,
          previousOwner: e.previousOwner,
          fought: e.fought,
        };
    }
  });
  results.push({
    seed,
    mode,
    winner: game.state.winner,
    day: game.state.day,
    errors: game.problems,
    firstCapture,
    firstHeroFight,
    firstSiege,
  });
}
process.stdout.write(JSON.stringify(results) + "\n");
if (results.some((r) => r.errors.length || r.winner === null)) process.exitCode = 1;
