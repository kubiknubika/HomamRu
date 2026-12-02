/** Диагностика баланса: преобразования карты и порядка объектов без изменения правил игры. */
import { createGame, playComputerGame } from "@homamru/core";
import type { GameContent, GameState, MapDefinition, ObjectState, Position } from "@homamru/core";
import type { ScenarioRun } from "./scenario.ts";

export const BALANCE_MODES = [
  "original",
  "swapped",
  "rotated",
  "horizontal",
  "vertical",
  "reverse-mines",
  "reverse-piles",
  "reverse-guards",
  "reverse-towns",
] as const;
export type BalanceMode = (typeof BALANCE_MODES)[number];

/** Отражение меняет местоположения, не меняя порядок игроков и объектов. */
export function balanceMap(map: MapDefinition, mode: BalanceMode): MapDefinition {
  if (mode === "swapped") {
    const [first, second] = map.players;
    if (first === undefined || second === undefined || map.players.length !== 2) {
      throw new Error("Нужна карта ровно с двумя игроками.");
    }
    return {
      ...map,
      players: [
        { ...second, kind: first.kind },
        { ...first, kind: second.kind },
      ],
      objects: map.objects?.map((object) =>
        object.type === "town" ? { ...object, owner: 1 - object.owner } : object,
      ),
    };
  }
  const flipX = mode === "rotated" || mode === "horizontal";
  const flipY = mode === "rotated" || mode === "vertical";
  const width = map.terrain[0]?.length ?? 0;
  const height = map.terrain.length;
  function position<T extends Position>(cell: T): T {
    return {
      ...cell,
      x: flipX ? width - 1 - cell.x : cell.x,
      y: flipY ? height - 1 - cell.y : cell.y,
    };
  }
  const rows = flipY ? map.terrain.toReversed() : map.terrain;
  return {
    ...map,
    terrain: rows.map((row) => (flipX ? [...row].toReversed().join("") : row)),
    players: map.players.map((player) => ({ ...player, hero: position(player.hero) })),
    objects: map.objects?.map(position),
  };
}

/** Меняет только порядок выбранных объектов после инициализации, не их ID и не жребий. */
export function balanceState(state: GameState, mode: BalanceMode): GameState {
  const objectType = {
    "reverse-mines": "mine",
    "reverse-piles": "pile",
    "reverse-guards": "guard",
    "reverse-towns": "town",
  } as const;
  const type = mode in objectType ? objectType[mode as keyof typeof objectType] : undefined;
  if (type === undefined) return state;
  const reversed = state.objects.filter((object) => object.type === type).toReversed();
  let index = 0;
  return {
    ...state,
    objects: state.objects.map((object): ObjectState =>
      object.type === type ? (reversed[index++] ?? object) : object,
    ),
  };
}

/** Партии с последовательными сидами и честным учётом незаконченных партий и ошибок. */
export function runBalanceStudy(
  mode: BalanceMode,
  count: number,
  firstSeed: number,
  original: MapDefinition,
  content: GameContent,
): ScenarioRun {
  const map = balanceMap(original, mode);
  const wins = [0, 0];
  const failures: string[] = [];
  let days = 0;
  let timeWins = 0;
  let sieges = 0;
  for (let seed = firstSeed; seed < firstSeed + count; seed += 1) {
    const created = createGame(map, seed, content);
    if (!created.ok) {
      failures.push(`Сид ${seed}: ${created.errors.map((error) => error.message).join("; ")}`);
      continue;
    }
    const game = playComputerGame(balanceState(created.state, mode), 120, (state, events) => {
      for (const event of events) {
        const siege = state.battle?.state.siege;
        if (event.type === "battleStarted" && siege !== null && siege !== undefined) sieges += 1;
        if (event.type === "gameOver" && event.byTime === true) timeWins += 1;
      }
    });
    const winner = game.state.winner;
    if (game.problems.length > 0 || game.state.outcome === null || winner === null) {
      failures.push(`Сид ${seed}: ${game.problems.join("; ") || "партия не окончена"}`);
      continue;
    }
    wins[winner] = (wins[winner] ?? 0) + 1;
    days += game.state.day;
  }
  const finished = count - failures.length;
  const average = finished > 0 ? Math.round((days * 10) / finished) / 10 : 0;
  return {
    ok: failures.length === 0,
    lines: [
      `Баланс ${mode}: ${count} партий, сиды ${firstSeed}–${firstSeed + count - 1}.`,
      `Карта: ${original.name} (${original.id}).`,
      `Побед: игрок 1 — ${wins[0]}, игрок 2 — ${wins[1]}; ошибки или незаконченные партии — ${failures.length}.`,
      `Средняя длительность — ${average} дней; побед по сроку — ${timeWins}; осад — ${sieges}.`,
    ],
    failures,
  };
}
