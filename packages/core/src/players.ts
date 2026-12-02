/**
 * Игроки: выбывание, семь дней без города, конец партии, захват города.
 * Спецификации: docs/mechanics/40-two-players.md, 41-victory.md.
 */
import { armyValue } from "./army.ts";
import { refreshTavern } from "./tavern.ts";
import type { GameEvent, GameState, PlayerState, TownState } from "./types.ts";

/** Сколько своих ходов игрок может закончить без города. Число — из Heroes 3. */
export const TOWNLESS_DAYS = 7;

function hasTown(state: GameState, player: number): boolean {
  return state.objects.some((object) => object.type === "town" && object.owner === player);
}

function hasHero(state: GameState, player: number): boolean {
  return state.heroes.some((hero) => hero.owner === player);
}

function withPlayer(
  state: GameState,
  player: number,
  change: (old: PlayerState) => PlayerState,
): GameState {
  return {
    ...state,
    players: state.players.map((candidate) =>
      candidate.id === player ? change(candidate) : candidate,
    ),
  };
}

/** Игрок выбывает: его героя больше нет на карте, в очереди ходов его пропускают. */
function eliminate(
  state: GameState,
  player: number,
  reason: "nothing" | "townless",
  events: GameEvent[],
): GameState {
  events.push({ type: "playerEliminated", player, reason });
  const out = withPlayer(state, player, (old) => ({
    ...old,
    eliminated: true,
    // У выбывшего по сроку счётчик остаётся: по нему видна причина (43-opponent-screen.md).
    townlessDays: reason === "townless" ? TOWNLESS_DAYS : null,
    tavern: [],
  }));
  return { ...out, heroes: out.heroes.filter((hero) => hero.owner !== player) };
}

/**
 * Проверяет, кто выбыл и не кончилась ли партия. Зовётся после всего, что отнимает
 * героя или город: конца боя, захвата города, конца хода игрока без города.
 */
export function settlePlayers(initial: GameState, events: GameEvent[]): GameState {
  let state = initial;
  for (const player of initial.players) {
    if (!player.eliminated && !hasTown(state, player.id) && !hasHero(state, player.id)) {
      state = eliminate(state, player.id, "nothing", events);
    }
  }
  if (state.outcome !== null) {
    return state;
  }
  const alive = state.players.filter((player) => !player.eliminated);
  if (state.players.length === 1) {
    if (alive.length > 0) {
      return state;
    }
    events.push({ type: "gameOver", outcome: "defeat", winner: null });
    return { ...state, outcome: "defeat" };
  }
  if (alive.length > 1) {
    return state;
  }
  const winner = alive[0]?.id ?? null;
  // Выбыли все сразу — победителя нет.
  const outcome = winner === null ? "defeat" : "victory";
  events.push({ type: "gameOver", outcome, winner });
  return { ...state, outcome, winner };
}

/**
 * Конец хода игрока без города: счётчик растёт; на седьмом таком ходу игрок выбывает.
 * Так в Heroes 3: счёт идёт в конце хода самого игрока.
 */
export function countTownlessDay(state: GameState, player: number, events: GameEvent[]): GameState {
  const current = state.players[player];
  const days = current?.townlessDays ?? null;
  if (days === null || current?.eliminated === true) {
    return state;
  }
  const next = days + 1;
  events.push({ type: "townlessCountdown", player, daysLeft: TOWNLESS_DAYS - next });
  const counted = withPlayer(state, player, (old) => ({ ...old, townlessDays: next }));
  if (next < TOWNLESS_DAYS) {
    return counted;
  }
  return settlePlayers(eliminate(counted, player, "townless", events), events);
}

/**
 * Город переходит к новому владельцу. Постройки и ждущие найма существа остаются,
 * гарнизон пуст. Прежний владелец без городов получает отсчёт, новый — таверну.
 */
export function captureTown(
  state: GameState,
  town: TownState,
  owner: number,
  fought: boolean,
  events: GameEvent[],
): GameState {
  const previousOwner = town.owner;
  const hadTown = hasTown(state, owner);
  events.push({ type: "townCaptured", townId: town.id, owner, previousOwner, fought });
  let next: GameState = {
    ...state,
    objects: state.objects.map((object) =>
      object.id === town.id && object.type === "town" ? { ...object, owner, garrison: [] } : object,
    ),
  };
  next = withPlayer(next, owner, (old) => ({ ...old, townlessDays: null }));
  if (!hadTown) {
    // У игрока не было таверны: герои в ней выбираются сразу (32-hero-hire.md).
    next = refreshTavern(next, owner, events);
  }
  if (!hasTown(next, previousOwner)) {
    next = withPlayer(next, previousOwner, (old) => ({ ...old, townlessDays: 0, tavern: [] }));
    events.push({ type: "townlessCountdown", player: previousOwner, daysLeft: TOWNLESS_DAYS });
  }
  return settlePlayers(next, events);
}

/** Следующий по очереди играющий после данного; `null` — день кончился. */
export function nextPlayerAfter(state: GameState, player: number): number | null {
  const next = state.players.find((candidate) => candidate.id > player && !candidate.eliminated);
  return next?.id ?? null;
}

/** Первый играющий в очереди. */
export function firstPlayer(state: GameState): number {
  return state.players.find((candidate) => !candidate.eliminated)?.id ?? 0;
}

/**
 * Сила игрока для победы по сроку: цена всех его армий — героев и гарнизонов,
 * плюс постройки в его городах (41-victory.md). Ничьей не бывает: при равенстве
 * побеждает тот, чьих героев и городов больше, затем — кто ходит первым.
 */
function strengthOfPlayer(state: GameState, player: number): { army: number; things: number } {
  const armies = state.heroes
    .filter((hero) => hero.owner === player)
    .map((hero) => armyValue(state, hero.army));
  const towns = state.objects.filter(
    (object): object is TownState => object.type === "town" && object.owner === player,
  );
  const garrisons = towns.map((town) => armyValue(state, town.garrison));
  const buildings = towns.length;
  const army = [...armies, ...garrisons].reduce((sum, value) => sum + value, 0);
  return { army, things: armies.length + buildings };
}

/**
 * Предел времени партии: день перевалил за предел карты — партия кончается,
 * побеждает сильнейший по армии (41-victory.md). `null` — предела нет или рано.
 */
export function timeLimitResult(state: GameState, events: GameEvent[]): GameState | null {
  const limit = state.map.daysLimit;
  if (limit === undefined || state.outcome !== null || state.day <= limit) {
    return null;
  }
  const alive = state.players.filter((player) => !player.eliminated);
  if (alive.length === 0 || (alive.length === 1 && state.players.length !== 1)) {
    return null;
  }
  const ranked = alive
    .map((player) => ({ id: player.id, ...strengthOfPlayer(state, player.id) }))
    .toSorted((a, b) => b.army - a.army || b.things - a.things || a.id - b.id);
  const winner = ranked[0]?.id ?? null;
  events.push({ type: "gameOver", outcome: "victory", winner, byTime: true });
  return { ...state, outcome: "victory", winner };
}
