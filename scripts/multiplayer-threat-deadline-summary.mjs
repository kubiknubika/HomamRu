// Сводка парных трасс: node scripts/multiplayer-threat-deadline-summary.mjs < /tmp/cohort.json
// Вход: { baseline: [трассы], candidate: [трассы] }.
import { readFileSync } from "node:fs";

if (process.argv.length !== 2) throw new Error("Парные трассы читаются из стандартного ввода.");
const data = JSON.parse(readFileSync(0, "utf8"));
if (!Array.isArray(data.baseline) || !Array.isArray(data.candidate))
  throw new Error("Нужны оба списка трасс.");
const key = (game) => `${game.mapId}:${game.seed}:${game.order.join(",")}`;
const base = new Map(data.baseline.map((game) => [key(game), game]));
const candidate = new Map(data.candidate.map((game) => [key(game), game]));
if (
  base.size !== data.baseline.length ||
  candidate.size !== data.candidate.length ||
  base.size !== candidate.size ||
  base.size === 0
)
  throw new Error("Неполные или повторяющиеся пары.");
const from = 85;
const to = 120;
const games = [];
for (const [id, alternative] of candidate) {
  const original = base.get(id);
  if (
    !original ||
    original.initialFingerprint !== alternative.initialFingerprint ||
    original.result.byTime ||
    !alternative.result.byTime ||
    alternative.result.day !== 121
  )
    throw new Error(`Не совпадает исходная позиция или отбор: ${id}`);
  const index = original.commands.findIndex(
    (entry, i) =>
      JSON.stringify(entry.command) !== JSON.stringify(alternative.commands[i]?.command),
  );
  if (index < 0 || !alternative.commands[index])
    throw new Error(`Нет первой разной команды: ${id}`);
  const before = original.commands[index];
  const changed = alternative.commands[index];
  if (
    !before.onMap ||
    !changed.onMap ||
    !before.before ||
    before.before !== changed.before ||
    before.day !== changed.day ||
    before.player !== changed.player
  )
    throw new Error(`Нет совпадающего состояния перед расхождением: ${id}`);
  const late = alternative.events.filter(({ day }) => day >= from && day <= to);
  const battles = late.filter(({ event }) => event.type === "battleStarted");
  const heroBattles = battles.filter(
    ({ event }) => event.guardId === null && event.defenderHeroId !== null,
  );
  const fieldBattles = heroBattles.filter(({ event }) => event.townId === null);
  const captures = late.filter(({ event }) => event.type === "townCaptured");
  const hires = late.filter(({ event }) => event.type === "heroHired");
  const groups = new Map();
  for (let i = 0; i < late.length; i += 1) {
    const start = late[i];
    if (
      start.event.type !== "battleStarted" ||
      start.event.guardId !== null ||
      start.event.defenderHeroId === null
    )
      continue;
    const finish = late
      .slice(i + 1)
      .find(({ event }) => event.type === "battleStarted" || event.type === "battleFinished");
    if (!finish || finish.event.type !== "battleFinished")
      throw new Error(`Нет окончания боя: ${id}`);
    if (finish.day !== start.day || finish.event.outcome !== "won") continue;
    const hire = hires.find(
      (record) =>
        record.day === start.day &&
        record.index > finish.index &&
        record.event.heroId === start.event.defenderHeroId,
    );
    if (!hire || !Number.isInteger(hire.owner)) continue;
    const attacker = alternative.commands[start.index]?.player;
    if (!Number.isInteger(attacker) || attacker === hire.owner)
      throw new Error(`Неизвестный участник боя: ${id}`);
    const group = JSON.stringify([attacker, hire.owner, start.event.defenderHeroId]);
    if (!groups.has(group)) groups.set(group, new Set());
    groups.get(group).add(start.day);
  }
  const recurring = [...groups]
    .map(([group, days]) => ({
      participants: JSON.parse(group),
      days: [...days].toSorted((a, b) => a - b),
    }))
    .toSorted(
      (a, b) =>
        b.days.length - a.days.length ||
        JSON.stringify(a.participants).localeCompare(JSON.stringify(b.participants), "en"),
    );
  games.push({
    mapId: alternative.mapId,
    seed: alternative.seed,
    order: alternative.order,
    baseline: original.result,
    candidate: alternative.result,
    firstDifference: {
      index,
      day: before.day,
      player: before.player,
      before: before.before,
      baselineCommand: before.command,
      candidateCommand: changed.command,
    },
    late: {
      battles: battles.length,
      heroBattles: heroBattles.length,
      fieldBattles: fieldBattles.length,
      hires: hires.length,
      captures: captures.length,
      daysWithBattle: new Set(battles.map(({ day }) => day)).size,
      repeatingVictoryAndRehire: recurring,
    },
  });
}
games.sort((a, b) => key(a).localeCompare(key(b), "en"));
process.stdout.write(`${JSON.stringify({ fromDay: from, throughDay: to, games }, null, 2)}\n`);
