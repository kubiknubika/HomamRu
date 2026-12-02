// Нормализованные стартовые состояния для парного сравнения бюджета долины.
// node scripts/valley-budget-fingerprint.mjs original 10001 60
import { createHash } from "node:crypto";
import { createGame } from "../packages/core/src/index.ts";
import { loadDefaults, loadRivalsMap } from "../packages/cli/src/files.ts";
import { balanceMap, balanceState } from "../packages/cli/src/balanceStudy.ts";

const [mode, firstText, countText, ...extra] = process.argv.slice(2);
const [first, count] = [firstText, countText].map(Number);
if (
  !["original", "swapped"].includes(mode) ||
  extra.length ||
  ![first, count, first + count - 1].every((n) => Number.isSafeInteger(n) && n > 0)
)
  throw new Error("Укажите расстановку original или swapped, первый сид и число сидов.");
const map = balanceMap(loadRivalsMap("open-valley"), mode);
const budgets = [
  { gold: 12000, wood: 15, ore: 15 },
  { gold: 4100, wood: 5, ore: 5 },
];
if (
  map.players.length !== 2 ||
  !budgets.some((b) =>
    map.players.every(
      (p) =>
        p.resources.gold === b.gold && p.resources.wood === b.wood && p.resources.ore === b.ore,
    ),
  )
)
  throw new Error("Неизвестный или неодинаковый бюджет.");
const content = loadDefaults(),
  rows = [];
for (let seed = first; seed < first + count; seed++) {
  const created = createGame(map, seed, content);
  if (!created.ok) throw new Error(JSON.stringify(created.errors));
  const state = balanceState(created.state, mode);
  const normalized = {
    ...state,
    currentPlayer: 0,
    players: state.players.map((player) => ({
      ...player,
      resources: { ...player.resources, gold: 12000, wood: 15, ore: 15 },
    })),
  };
  rows.push({
    seed,
    fingerprint: createHash("sha256").update(JSON.stringify(normalized)).digest("hex"),
  });
}
process.stdout.write(
  `${JSON.stringify({ mapId: "open-valley", mode, firstSeed: first, seedCount: count, rows })}\n`,
);
