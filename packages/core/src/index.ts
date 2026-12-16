export { applyCommand, replay } from "./commands.ts";
export type { ReplayResult } from "./commands.ts";
export { createGame, DAILY_MOVEMENT, heroIdOf } from "./game.ts";
export type { CreateGameResult } from "./game.ts";
export {
  cellsAlong,
  isPassableTerrain,
  MAX_PLAYERS,
  TERRAIN_LAND,
  TERRAIN_OBSTACLE,
  TERRAIN_ROAD,
  TERRAIN_ROUGH,
  TERRAIN_SYMBOLS,
  validateMap,
} from "./map.ts";
export type { MapError } from "./map.ts";
export { findPath } from "./pathfinding.ts";
export type { PathResult } from "./pathfinding.ts";
export { formatEvent, renderState } from "./render.ts";
export { createRng, nextFloat, nextInt, nextUint32 } from "./rng.ts";
export type { RngResult, RngState } from "./rng.ts";
export { calendarOf } from "./time.ts";
export { incomeOf, MINE_INCOME, objectAt } from "./objects.ts";
export { TAVERN_OFFERS } from "./tavern.ts";
export type {
  GameContent,
  HeroKind,
  HireHeroCommand,
  OpponentRules,
  TavernOffer,
  TavernRules,
} from "./tavernTypes.ts";
export {
  buildObstacle,
  missingResources,
  TOWN_BASE_INCOME,
  townIncome,
  townOf,
  weeklyGrowth,
} from "./town.ts";
export {
  GUARD_MAX_COUNT,
  guardWatching,
  POWER_PER_CREATURE,
  QUANTITY_SCALE,
  quantityRange,
  quantityWord,
} from "./guards.ts";
export { MAX_STACKS } from "./battle/types.ts";
export { guardBattleCommand, playBattleOut } from "./battleAuto.ts";
export { chooseMapCommand, computerCommand } from "./opponent.ts";
export { playComputerGame, TURN_COMMAND_LIMIT } from "./opponentGame.ts";
export type { ComputerGame } from "./opponentGame.ts";
export { armyValue } from "./army.ts";
export type { BattlePlayedOut } from "./battleAuto.ts";
export { experienceForLevel, levelOf, MAX_LEVEL } from "./hero.ts";
export type { BattleOutcome, StackLoss } from "./events.ts";
export { DIRECTIONS, MINE_KINDS, REJECT_CODES, RESOURCES, STATE_VERSION } from "./types.ts";
export type {
  Command,
  CommandRejected,
  CommandResult,
  Direction,
  GameEvent,
  GameState,
  ArmyStack,
  BuildingDefinition,
  GuardState,
  HeroState,
  MapBattle,
  MapDefinition,
  MapObjectDefinition,
  MapState,
  ObjectState,
  PlayerMapKnowledge,
  RememberedHero,
  RememberedObject,
  Position,
  RejectCode,
  ResourceAmounts,
  Resource,
  Resources,
  TownCommand,
  TownState,
} from "./types.ts";
export { applyBattleCommand, replayBattle } from "./battle/commands.ts";
export type { BattleReplayResult } from "./battle/commands.ts";
export { createBattle } from "./battle/create.ts";
export { attackOf, damageRange, defenseOf } from "./battle/damage.ts";
export { turnQueue } from "./battle/turns.ts";
export type { CreateBattleResult } from "./battle/create.ts";
export { BATTLE_HEIGHT, BATTLE_WIDTH, distance, neighbours } from "./battle/hex.ts";
export type { Cell } from "./battle/hex.ts";
export {
  activeStackOf,
  commandingSide,
  attackCells,
  canShoot,
  findStack,
  reachableCells,
  walkRoute,
  walkSteps,
} from "./battle/queries.ts";
export { formatBattleEvent, renderBattle } from "./battle/render.ts";
export {
  GATE_BRIDGE,
  GATE_INNER,
  GATE_OUTER,
  gateOpen,
  hasWallPenalty,
  isMachine,
  isMoat,
  MOAT_DAMAGE,
  MOAT_DEFENSE,
  wallCells,
  wallPartCell,
} from "./battle/siege.ts";
export type { SiegeState, Tower, WallPart } from "./battle/siege.ts";
export { BATTLE_REJECT_CODES, BATTLE_VERSION } from "./battle/types.ts";
export type {
  ArmyDefinition,
  BattleCommand,
  BattleCommandResult,
  BattleDefinition,
  BattleEvent,
  BattleRejectCode,
  BattleResult,
  BattleSide,
  BattleState,
  CreatureDefinition,
  StackState,
} from "./battle/types.ts";
export { chooseBattleCommand } from "./battle/ai.ts";
export { SPELL_AREAS, SPELL_EFFECTS, SPELL_SCHOOLS, spellAtMastery } from "./spells.ts";
export {
  learnableLevel,
  manaPerDay,
  masteryOf,
  MAX_SKILLS,
  formatSkills,
  SKILL_IDS,
  SKILL_LEVEL_NAMES,
  SKILL_NAMES,
  skillLevel,
  scoutingBonus,
  sorceryPercent,
} from "./skills.ts";
export type { HeroSkill, SkillId } from "./skills.ts";
export { heroChoosingSkill } from "./hero.ts";
export type { SpellDefinition } from "./spells.ts";
export { BOOK_PRICE, guildLevel, guildSpells, maxMana } from "./magic.ts";
export { marketCount, marketRate } from "./market.ts";
export {
  emptyMapKnowledge,
  fullyRevealedMapKnowledge,
  HERO_VIEW_RADIUS,
  heroObservationsFor,
  heroViewRadius,
  isCellVisible,
  mapKnowledgeView,
  objectObservationsFor,
  surveyAir,
  surveyEarth,
  terrainKnownTo,
  terrainVisibleTo,
  TOWN_VIEW_RADIUS,
  UNKNOWN_TERRAIN,
  updateMapKnowledge,
  visionsRange,
} from "./vision.ts";
export type { HeroObservation, ObjectObservation } from "./vision.ts";
export {
  isMapSpell,
  mapSpellProblem,
  mapSpellsOf,
  portalTowns,
  shownArmy,
  visionsAt,
  visionsReach,
} from "./mapSpells.ts";
export type { ShownStack } from "./mapSpells.ts";
export type { MarketRate } from "./market.ts";
export {
  canTarget,
  hypnosisLimit,
  castableSpells,
  spellTargetsOf,
  spellValue,
} from "./battle/cast.ts";
export { aimsAtCell, areaCells, areaVictims } from "./battle/area.ts";
export type { SpellAim } from "./battle/area.ts";
export { isFieldSpell, removableAt, teleportCells } from "./battle/field.ts";
export { forceFieldCells } from "./battle/fieldCells.ts";
export { trapCount } from "./battle/traps.ts";
export {
  cloneCell,
  countAfter,
  isLifeSpell,
  lifeTarget,
  resurrectHealth,
  sacrificeHealth,
  sacrificeVictim,
} from "./battle/life.ts";
export { commanderOf, luckOf, moraleOf, speedOf } from "./battle/effects.ts";
export { randomBattle, randomSiege, runAutoBattle } from "./battle/autobattle.ts";
export { TOWNLESS_DAYS } from "./players.ts";
export { townsOf } from "./opponentTown.ts";
