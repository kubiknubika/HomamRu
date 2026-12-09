// Локальный кэш успешных прогонов по пакетам. CI и --full всегда запускают всё.
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  lstatSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const groups = ["core", "data", "cli", "client"];
const dir = join(root, ".vitest");
const cachePath = join(dir, "incremental-tests.json");
const lockPath = join(dir, "incremental-tests.lock");
const args = process.argv.slice(2);
const full = args.length === 1 && args[0] === "--full";
const filtered = args.length > 0 && !full;
const ci = Boolean(process.env.CI && process.env.CI !== "false" && process.env.CI !== "0");
const vitest = join(root, "node_modules/vitest/vitest.mjs");

function run(filters = []) {
  const result = spawnSync(process.execPath, [vitest, "run", "--allowOnly=false", ...filters], {
    cwd: root,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

// Список включает отслеживаемые и неотслеживаемые файлы, но не игнорируемые Git.
function snapshot() {
  const listed = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  const files = [...new Set(listed.split("\0").filter(Boolean))].toSorted();
  const hashes = Object.fromEntries(
    ["shared", "cli", "client"].map((name) => [name, createHash("sha256")]),
  );
  for (const path of files) {
    const part = path.startsWith("packages/cli/")
      ? "cli"
      : path.startsWith("packages/client/")
        ? "client"
        : "shared";
    const hash = hashes[part];
    const absolute = join(root, path);
    hash.update(JSON.stringify(path));
    try {
      const stat = lstatSync(absolute);
      hash.update(JSON.stringify([stat.mode, stat.isSymbolicLink()]));
      hash.update(createHash("sha256").update(readFileSync(absolute)).digest());
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      hash.update("missing");
    }
  }
  // Переменные pnpm меняются от имени команды, но не влияют на правила тестов.
  const env = Object.entries(process.env)
    .filter(([key]) => !key.startsWith("npm_") && !["_", "PWD", "OLDPWD", "SHLVL"].includes(key))
    .toSorted(([a], [b]) => a.localeCompare(b));
  const shared = hashes.shared
    .update(
      JSON.stringify([
        root,
        process.version,
        process.platform,
        process.arch,
        process.execPath,
        env,
      ]),
    )
    .update(readFileSync(join(root, "node_modules/.pnpm/lock.yaml")))
    .digest("hex");
  const cli = hashes.cli.digest("hex");
  const client = hashes.client.digest("hex");
  // Консольные тесты также читают CSS и ассеты клиента.
  return {
    core: shared,
    data: shared,
    cli: createHash("sha256").update(shared).update(cli).update(client).digest("hex"),
    client: createHash("sha256").update(shared).update(client).digest("hex"),
  };
}

function readCache() {
  try {
    const value = JSON.parse(readFileSync(cachePath, "utf8"));
    return value.version === 1 && value.groups && typeof value.groups === "object"
      ? value.groups
      : {};
  } catch {
    return {};
  }
}

function writeCache(value) {
  const temp = `${cachePath}.${process.pid}.tmp`;
  try {
    mkdirSync(dir, { recursive: true });
    // Сохраняются только хеши: значения переменных окружения в кэш не попадают.
    const data = JSON.stringify({ version: 1, groups: value });
    writeFileSync(temp, data, { mode: 0o600 });
    renameSync(temp, cachePath);
  } finally {
    rmSync(temp, { force: true });
  }
}

function main() {
  if (ci) return run(filtered ? args : []);
  if (filtered) {
    // Отдельный прогон мог завершиться ошибкой: прежний общий успех больше не использовать.
    rmSync(cachePath, { force: true });
    return run(args);
  }
  mkdirSync(dir, { recursive: true });
  let lock;
  try {
    lock = openSync(lockPath, "wx", 0o600);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    process.stdout.write(
      "Другой запуск или оставшаяся блокировка: запускаются все тесты без кэша.\n",
    );
    return run();
  }
  try {
    let before;
    try {
      before = snapshot();
    } catch (error) {
      process.stderr.write(
        `Не удалось проверить входы (${error.message}); запускаются все тесты без кэша.\n`,
      );
      return run();
    }
    const cache = readCache();
    const selected = full ? groups : groups.filter((name) => cache[name] !== before[name]);
    if (selected.length === 0) {
      process.stdout.write(
        "Тесты: входы без изменений, используются результаты предыдущего успешного запуска.\n",
      );
      return 0;
    }
    for (const name of selected) delete cache[name];
    writeCache(cache);
    const filters =
      selected.length === groups.length ? [] : selected.map((name) => `packages/${name}/src/`);
    process.stdout.write(`Тесты: запуск групп ${selected.join(", ")}.\n`);
    const status = run(filters);
    if (status !== 0) return status;
    let after;
    try {
      after = snapshot();
    } catch {
      process.stderr.write("Не удалось повторно проверить входы; результаты не закэшированы.\n");
      return 0;
    }
    for (const name of selected) if (before[name] === after[name]) cache[name] = before[name];
    writeCache(cache);
    if (groups.some((name) => before[name] !== after[name])) {
      process.stderr.write("Входы изменились во время тестов; повторите запуск.\n");
      return 1;
    }
    return 0;
  } finally {
    closeSync(lock);
    rmSync(lockPath, { force: true });
  }
}

try {
  process.exitCode = main();
} catch (error) {
  process.stderr.write(`Ошибка запуска тестов: ${error.message}\n`);
  process.exitCode = 1;
}
