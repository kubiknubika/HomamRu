/** Отдельная временная сборка без assets; исходное дерево никогда не перемещается. */
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scratch = mkdtempSync(join(tmpdir(), "homamru-empty-assets-"));
function copy(path) {
  cpSync(join(root, path), join(scratch, path), { recursive: true });
}
function link(path) {
  symlinkSync(
    join(root, path),
    join(scratch, path),
    process.platform === "win32" ? "junction" : "dir",
  );
}
function run(args) {
  const result = spawnSync(process.execPath, args, {
    cwd: scratch,
    env: { ...process.env, HOMAMRU_EMPTY_ASSETS: "1" },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`Команда завершилась с кодом ${result.status ?? result.signal}`);
}
try {
  mkdirSync(join(scratch, "packages/client"), { recursive: true });
  for (const file of [
    "package.json",
    "tsconfig.base.json",
    "playwright.config.js",
    "tests/browser-empty",
  ])
    copy(file);
  for (const file of ["index.html", "package.json", "tsconfig.json", "vite.config.ts", "src"])
    copy(`packages/client/${file}`);
  for (const path of [
    "node_modules",
    "packages/client/node_modules",
    "packages/core",
    "packages/data",
    "data",
  ])
    link(path);
  run([
    "packages/client/node_modules/vite/bin/vite.js",
    "build",
    "packages/client",
    "--base",
    "/demo/",
  ]);
  run(["node_modules/@playwright/test/cli.js", "test", "--config=playwright.config.js"]);
} catch (error) {
  const results = join(scratch, "test-results");
  if (existsSync(results))
    cpSync(results, join(root, "test-results", "empty-assets"), { recursive: true });
  process.stderr.write(`${String(error)}\n`);
  process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
