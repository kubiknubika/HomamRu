// Повтор новых сроков опыта: node scripts/multiplayer-threat-deadline-cohort.mjs candidate 0 3
// baseline — запускать в основном дереве, candidate — только в копии с опытным патчем.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const [version, shardText, countText, ...extra] = process.argv.slice(2);
const shard = Number(shardText);
const count = Number(countText);
if (
  !["baseline", "candidate"].includes(version) ||
  !/^(0|[1-9]\d*)$/.test(shardText ?? "") ||
  !/^[1-9]\d*$/.test(countText ?? "") ||
  !Number.isSafeInteger(shard) ||
  !Number.isSafeInteger(count) ||
  shard >= count ||
  extra.length
)
  throw new Error("Укажите baseline или candidate, номер доли с нуля и число долей.");
const source = JSON.parse(
  readFileSync(new URL("../docs/analysis/threat-order-results.json", import.meta.url), "utf8"),
);
const key = (row) => `${row.seed}:${row.order.join(",")}`;
const selection = [];
for (const map of source.maps) {
  const baseline = new Map(map.baseline.map((row) => [key(row), row]));
  const candidate = new Map(map.candidate.map((row) => [key(row), row]));
  const fingerprints = new Map(map.initialStates.rows.map((row) => [key(row), row.fingerprint]));
  if (
    baseline.size !== map.baseline.length ||
    candidate.size !== map.candidate.length ||
    fingerprints.size !== map.initialStates.rows.length ||
    baseline.size !== candidate.size ||
    baseline.size !== fingerprints.size
  )
    throw new Error(`Неполные или повторяющиеся результаты ${map.mapId}`);
  for (const [id, alternative] of candidate) {
    const original = baseline.get(id);
    const initialFingerprint = fingerprints.get(id);
    if (!original || !initialFingerprint) throw new Error(`Нет пары или хеша: ${map.mapId} ${id}`);
    if (alternative.byTime && !original.byTime)
      selection.push({ mapId: map.mapId, original, alternative, initialFingerprint });
  }
}
selection.sort(
  (a, b) =>
    a.mapId.localeCompare(b.mapId, "en") ||
    a.original.seed - b.original.seed ||
    a.original.order.join(",").localeCompare(b.original.order.join(","), "en"),
);
const script = fileURLToPath(new URL("./multiplayer-deadline-trace.mjs", import.meta.url));
const games = [];
for (const [index, row] of selection.entries()) {
  if (index % count !== shard) continue;
  const expected = version === "baseline" ? row.original : row.alternative;
  const processResult = spawnSync(
    process.execPath,
    [script, row.mapId, String(expected.seed), expected.order.join(",")],
    { encoding: "utf8", timeout: 180_000, maxBuffer: 20 * 1024 * 1024 },
  );
  if (processResult.status !== 0)
    throw new Error(
      `Ошибка повтора ${row.mapId} ${key(expected)}: ${processResult.stderr} ${processResult.error ?? ""}`,
    );
  const trace = JSON.parse(processResult.stdout);
  if (
    trace.mapId !== row.mapId ||
    key(trace) !== key(expected) ||
    trace.initialFingerprint !== row.initialFingerprint ||
    JSON.stringify(trace.result) !==
      JSON.stringify({ winner: expected.winner, day: expected.day, byTime: expected.byTime })
  )
    throw new Error(`Повтор ${row.mapId} ${key(expected)} не совпадает с прежней серией`);
  games.push(trace);
}
process.stdout.write(
  `${JSON.stringify({ version, shard, shardCount: count, selectionCount: selection.length, games })}\n`,
);
