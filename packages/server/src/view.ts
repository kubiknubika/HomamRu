import { emptyMapKnowledge, mapKnowledgeView } from "@homamru/core";
import type {
  GameEvent,
  GameState,
  HeroState,
  ObjectState,
  Resources,
  TownState,
} from "@homamru/core";
import type { MultiplayerGameSync } from "@homamru/data";
import type { GameUpdate } from "./rooms.ts";

const EMPTY_RESOURCES: Resources = {
  gold: 0,
  wood: 0,
  ore: 0,
  mercury: 0,
  sulfur: 0,
  crystal: 0,
  gems: 0,
};
const HIDDEN_RNG = { s: 0 } as const;

function hideHeroDetails(hero: HeroState): HeroState {
  return {
    ...hero,
    movement: 0,
    attack: 0,
    defense: 0,
    spellPower: 0,
    knowledge: 0,
    mana: 0,
    book: false,
    spells: [],
    visions: 0,
    disguise: 0,
    skills: [],
    skillOffer: [],
    skillsOwed: 0,
    army: [],
    experience: 0,
    level: 1,
  };
}

function hideEnemyTown(object: ObjectState, seat: number): ObjectState {
  if (object.type !== "town" || object.owner === seat) return object;
  const town: TownState = {
    ...object,
    buildings: [],
    builtToday: false,
    available: [],
    garrison: [],
    spells: [],
  };
  return town;
}

function battleSeatSide(state: GameState, seat: number): 0 | 1 | null {
  const battle = state.battle;
  if (battle === null) return null;
  const ownerOf = (id: string | null): number | undefined =>
    state.heroes.find((hero) => hero.id === id)?.owner;
  if (ownerOf(battle.heroId) === seat) return 0;
  const town = state.objects.find((object) => object.id === battle.townId);
  const defender = ownerOf(battle.defenderHeroId) ?? (town?.type === "town" ? town.owner : null);
  return defender === seat ? 1 : null;
}

function viewState(state: GameState, seat: 0 | 1): GameState {
  const visible = mapKnowledgeView(state, seat);
  const sanitizeObject = (object: ObjectState): ObjectState => hideEnemyTown(object, seat);
  const viewer = visible.players.find((player) => player.id === seat);
  const safeViewerKnowledge = viewer?.mapKnowledge ?? emptyMapKnowledge(state.map);
  const players = visible.players.map((player) => {
    if (player.id !== seat) {
      return {
        ...player,
        kind: "computer" as const,
        resources: EMPTY_RESOURCES,
        tavern: [],
        mapKnowledge: emptyMapKnowledge(state.map),
      };
    }
    return {
      ...player,
      kind: "human" as const,
      mapKnowledge: {
        ...safeViewerKnowledge,
        rememberedObjects: safeViewerKnowledge.rememberedObjects.map((entry) => ({
          ...entry,
          object: sanitizeObject(entry.object),
        })),
        rememberedHeroes: safeViewerKnowledge.rememberedHeroes.map((entry) => ({
          ...entry,
          hero: entry.hero.owner === seat ? entry.hero : hideHeroDetails(entry.hero),
        })),
      },
    };
  });
  const battleVisible = battleSeatSide(state, seat) !== null;
  const battle =
    visible.battle === null || !battleVisible
      ? null
      : { ...visible.battle, state: { ...visible.battle.state, rng: HIDDEN_RNG } };
  return {
    ...visible,
    rng: HIDDEN_RNG,
    players,
    objects: visible.objects.map(sanitizeObject),
    heroes: visible.heroes.map((hero) => (hero.owner === seat ? hero : hideHeroDetails(hero))),
    battle,
  };
}

function heroOwner(state: GameState, id: string): number | undefined {
  return state.heroes.find((hero) => hero.id === id)?.owner;
}

function townOwner(state: GameState, id: string): number | undefined {
  const town = state.objects.find((object) => object.id === id);
  return town?.type === "town" ? town.owner : undefined;
}

function visibleObjectIds(state: GameState, seat: 0 | 1): Set<string> {
  return new Set(mapKnowledgeView(state, seat).objects.map((object) => object.id));
}

function visibleEvent(
  event: GameEvent,
  before: GameState,
  after: GameState,
  seat: 0 | 1,
  battleParticipants: readonly (0 | 1)[],
): boolean {
  const objectIds = visibleObjectIds(after, seat);
  switch (event.type) {
    case "heroStepped":
      return heroOwner(before, event.heroId) === seat || heroOwner(after, event.heroId) === seat;
    case "turnEnded":
    case "incomeReceived":
    case "pilePicked":
    case "resourcesTraded":
    case "tavernChanged":
      return event.player === seat;
    case "dayStarted":
    case "gameOver":
    case "playerEliminated":
      return true;
    case "mineCaptured":
      return event.owner === seat || event.previousOwner === seat || objectIds.has(event.objectId);
    case "guardGrew":
    case "guardDefeated":
      return (
        objectIds.has(event.objectId) ||
        (event.type === "guardDefeated" && before.currentPlayer === seat)
      );
    case "battleStarted":
    case "battle":
    case "battleFinished":
      return battleParticipants.includes(seat);
    case "heroDied":
    case "experienceGained":
    case "skillsOffered":
    case "skillLearned":
    case "levelGained":
    case "bookBought":
    case "mapSpellCast":
      return heroOwner(before, event.heroId) === seat || heroOwner(after, event.heroId) === seat;
    case "garrisonJoined":
      return townOwner(before, event.townId) === seat || heroOwner(before, event.heroId) === seat;
    case "townCaptured":
      return event.owner === seat || event.previousOwner === seat || objectIds.has(event.townId);
    case "townlessCountdown":
      return true;
    case "buildingBuilt":
    case "creaturesGrew":
    case "creaturesRecruited":
    case "creaturesTransferred":
    case "heroHired":
    case "spellsLearned":
      return townOwner(before, event.townId) === seat || townOwner(after, event.townId) === seat;
  }
}

export function gameSyncForSeat(update: GameUpdate, seat: 0 | 1): MultiplayerGameSync {
  const before = update.beforeState ?? update.state;
  const battleVisible = update.battleParticipants.includes(seat);
  const events = update.events.filter((event) =>
    visibleEvent(event, before, update.state, seat, update.battleParticipants),
  );
  const game: MultiplayerGameSync = {
    revision: update.revision,
    state: viewState(update.state, seat),
    events,
    battleState:
      battleVisible && update.battleState !== null
        ? { ...update.battleState, rng: HIDDEN_RNG }
        : null,
    opening: battleVisible ? update.opening : [],
    battleParticipants: update.battleParticipants,
    battleActive: update.state.battle !== null,
    ...(update.requestId === undefined ? {} : { requestId: update.requestId }),
  };
  return game;
}
