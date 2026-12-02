import { createGame, playComputerGame, armyValue } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { BALANCE_MODES, balanceState, balanceMap } from "../packages/cli/src/balanceStudy.ts";
const mode = process.argv[2] ?? "original",
  seed = Number(process.argv[3] ?? 1),
  mapId = process.argv[4] ?? "four-corners";
if (
  !BALANCE_MODES.includes(mode) ||
  !Number.isSafeInteger(seed) ||
  seed < 1 ||
  !/^[a-z0-9-]+$/.test(mapId)
)
  throw Error("Укажите вариант, положительный целый сид и идентификатор карты.");
const m = loadRivalsMap(mapId);
const c = createGame(balanceMap(m, mode), seed, loadDefaults());
if (!c.ok) throw Error(JSON.stringify(c.errors));
const state = balanceState(c.state, mode),
  snapshots = [],
  events = [];
let active = null;
const result = playComputerGame(state, 120, (s, es) => {
  for (const e of es) {
    if (e.type === "battleStarted") {
      active = {
        day: s.day,
        attacker: e.heroId,
        defender: e.defenderHeroId,
        guard: e.guardId,
        town: e.townId,
        attackerVal: armyValue(s, s.heroes.find((h) => h.id === e.heroId)?.army ?? []),
        defenderVal: armyValue(s, s.heroes.find((h) => h.id === e.defenderHeroId)?.army ?? []),
        heroes: s.heroes.map((h) => ({
          id: h.id,
          owner: h.owner,
          x: h.x,
          y: h.y,
          army: h.army,
          spells: h.spells,
          skills: h.skills,
        })),
        siege: !!s.battle?.state.siege,
      };
      events.push({ day: s.day, active, kind: "battleStarted" });
    }
    if (e.type === "battleFinished") {
      events.push({
        day: s.day,
        active,
        kind: "battleFinished",
        outcome: e.outcome,
        heroLosses: e.heroLosses,
        defenderLosses: e.defenderLosses,
      });
      active = null;
    }
    if (
      [
        "gameOver",
        "townCaptured",
        "buildingBuilt",
        "mineCaptured",
        "heroDied",
        "spellsLearned",
        "bookBought",
        "heroHired",
      ].includes(e.type)
    )
      events.push({ day: s.day, event: e });
    if (
      e.type === "turnEnded" &&
      e.player === 1 &&
      es.some((event) => event.type === "dayStarted")
    ) {
      snapshots.push({
        day: s.day - 1,
        rng: s.rng.s,
        heroes: s.heroes.map((h) => ({
          id: h.id,
          owner: h.owner,
          x: h.x,
          y: h.y,
          army: h.army,
          val: armyValue(s, h.army),
          level: h.level,
          spells: h.spells,
          skills: h.skills,
        })),
        players: s.players.map((p) => ({ id: p.id, resources: p.resources })),
        towns: s.objects
          .filter((o) => o.type === "town")
          .map((t) => ({
            id: t.id,
            owner: t.owner,
            buildings: t.buildings,
            garrison: t.garrison,
            val: armyValue(s, t.garrison),
          })),
        mines: s.objects
          .filter((o) => o.type === "mine" && o.owner !== null)
          .map((o) => ({ id: o.id, owner: o.owner, kind: o.kind }))
          .toSorted((a, b) => a.id.localeCompare(b.id)),
      });
    }
  }
});
process.stdout.write(
  JSON.stringify({
    mode,
    seed,
    mapId,
    winner: result.state.winner,
    day: result.state.day,
    problems: result.problems,
    snapshots,
    events,
  }) + "\n",
);
if (result.problems.length || result.state.outcome === null || result.state.winner === null)
  process.exitCode = 1;
