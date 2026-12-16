import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it } from "vitest";

const source = fileURLToPath(new URL("../../../scripts/incremental-tests.mjs", import.meta.url));
let dir = "";

function put(path: string, text: string) {
  const full = join(dir, path);
  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, text);
}

function setup() {
  dir = mkdtempSync(join(tmpdir(), "homam-incremental-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  put(".gitignore", "node_modules/\n.vitest/\n.vitest-calls\n.fail-next\n.change-next\n");
  put("package.json", "{}\n");
  put("node_modules/.pnpm/lock.yaml", "lock\n");
  put(
    "node_modules/vitest/vitest.mjs",
    `import { appendFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';\nappendFileSync('.vitest-calls', JSON.stringify(process.argv.slice(2))+'\\n');\nif (existsSync('.fail-next')) { unlinkSync('.fail-next'); process.exit(1); }\nif (existsSync('.change-next')) { const path = readFileSync('.change-next', 'utf8'); unlinkSync('.change-next'); writeFileSync(path, 'changed during run'); }\nif (process.env.FAKE_CHANGE_PATH) writeFileSync(process.env.FAKE_CHANGE_PATH, 'changed during run');\nif (process.env.FAKE_FAIL === 'yes') process.exit(1);\n`,
  );
  for (const name of ["core", "data", "cli", "client"]) {
    put(`packages/${name}/src/example.test.ts`, "test\n");
  }
  put("data/maps/example.yaml", "map\n");
  put("scripts/aux.mjs", "script\n");
  put("docs/analysis/example.json", "{}\n");
}

function run(args: string[] = [], env: Record<string, string> = {}) {
  return spawnSync(process.execPath, [source, ...args], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, CI: "", ...env },
  });
}

function calls(): string[][] {
  try {
    return readFileSync(join(dir, ".vitest-calls"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as string[]);
  } catch {
    return [];
  }
}

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

it("первый запуск полный, повтор без изменений использует результаты", () => {
  setup();
  expect(run().status).toBe(0);
  expect(calls()).toEqual([["run", "--allowOnly=false"]]);
  const second = run();
  expect(second.status).toBe(0);
  expect(second.stdout).toContain("без изменений");
  expect(calls()).toHaveLength(1);
});

it("изменения клиента запускают клиент и зависимые тесты консоли, общие данные — все", () => {
  setup();
  expect(run().status).toBe(0);
  put("packages/client/src/new.ts", "changed\n");
  expect(run().status).toBe(0);
  expect(calls().at(-1)).toEqual([
    "run",
    "--allowOnly=false",
    "packages/cli/src/",
    "packages/client/src/",
  ]);
  put("packages/cli/src/example.test.ts", "changed\n");
  expect(run().status).toBe(0);
  expect(calls().at(-1)).toEqual(["run", "--allowOnly=false", "packages/cli/src/"]);
  put("data/maps/example.yaml", "changed\n");
  expect(run().status).toBe(0);
  expect(calls().at(-1)).toEqual(["run", "--allowOnly=false"]);
  expect(calls()).toHaveLength(4);
});

it("изменения и удаление стилей и ассетов клиента повторно проверяют консоль и клиент", () => {
  setup();
  put("packages/client/src/styles.css", "style\n");
  put("packages/client/public/assets/map/a.png", "image\n");
  expect(run().status).toBe(0);
  put("packages/client/src/styles.css", "different style\n");
  expect(run().status).toBe(0);
  put("packages/client/public/assets/map/a.png", "different image\n");
  expect(run().status).toBe(0);
  put("packages/client/public/assets/map/b.png", "new image\n");
  expect(run().status).toBe(0);
  rmSync(join(dir, "packages/client/public/assets/map/a.png"));
  expect(run().status).toBe(0);
  expect(calls().slice(1)).toEqual(
    Array.from({ length: 4 }, () => [
      "run",
      "--allowOnly=false",
      "packages/cli/src/",
      "packages/client/src/",
    ]),
  );
});

it("следит за содержимым, добавлением и удалением скриптов и сохранённых данных", () => {
  setup();
  expect(run().status).toBe(0);
  put("docs/analysis/example.json", '{"changed":true}\n');
  expect(run().status).toBe(0);
  rmSync(join(dir, "scripts/aux.mjs"));
  expect(run().status).toBe(0);
  put("scripts/new.mjs", "script\n");
  expect(run().status).toBe(0);
  expect(calls()).toHaveLength(4);
  expect(calls().every((call) => call.length === 2)).toBe(true);
});

it("документация и экспериментальные патчи остаются общими входами", () => {
  setup();
  expect(run().status).toBe(0);
  put("docs/content/creatures.md", "creatures\n");
  expect(run().status).toBe(0);
  put("docs/experiments/balance/reversed-turn-order.patch", "patch\n");
  expect(run().status).toBe(0);
  put("docs/analysis/work-round-timing.md", "report\n");
  expect(run().status).toBe(0);
  expect(calls()).toEqual(Array.from({ length: 4 }, () => ["run", "--allowOnly=false"]));
});

it("ошибка не сохраняется как успех; полный запуск и CI не используют кэш", () => {
  setup();
  expect(run([], { FAKE_FAIL: "yes" }).status).not.toBe(0);
  expect(run().status).toBe(0);
  expect(run(["--full"]).status).toBe(0);
  expect(run([], { CI: "true" }).status).toBe(0);
  expect(calls()).toHaveLength(4);
  expect(calls().every((call) => call.length === 2)).toBe(true);
});

it("повторяет проваленную группу после прежнего успеха и не кэширует отказ", () => {
  setup();
  expect(run().status).toBe(0);
  put("packages/client/src/new.ts", "new\n");
  put(".fail-next", "");
  expect(run().status).toBe(1);
  expect(run().status).toBe(0);
  expect(calls().slice(1)).toEqual([
    ["run", "--allowOnly=false", "packages/cli/src/", "packages/client/src/"],
    ["run", "--allowOnly=false", "packages/cli/src/", "packages/client/src/"],
  ]);
});

it("повреждённый кэш и занятая блокировка не пропускают тесты", () => {
  setup();
  expect(run().status).toBe(0);
  put(".vitest/incremental-tests.json", "not json");
  expect(run().status).toBe(0);
  put(".vitest/incremental-tests.lock", "stale");
  const locked = run();
  expect(locked.status).toBe(0);
  expect(locked.stdout).toContain("блокировка");
  expect(calls()).toEqual(Array.from({ length: 3 }, () => ["run", "--allowOnly=false"]));
});

it("изменение входа во время тестов не выдаётся за проверенный результат", () => {
  setup();
  const env = { FAKE_CHANGE_PATH: join(dir, "data/map.yaml") };
  const result = run([], env);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("во время тестов");
  expect(run().status).toBe(0);
  expect(calls()).toHaveLength(2);
});

it("обнаруживает изменения даже незапущенной группы во время выборочных тестов", () => {
  setup();
  expect(run().status).toBe(0);
  put("packages/cli/src/example.test.ts", "updated\n");
  put(".change-next", join(dir, "packages/client/src/example.test.ts"));
  const result = run();
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("во время тестов");
  expect(calls().at(-1)).toEqual(["run", "--allowOnly=false", "packages/cli/src/"]);
  expect(run().status).toBe(0);
  expect(calls().at(-1)).toEqual([
    "run",
    "--allowOnly=false",
    "packages/cli/src/",
    "packages/client/src/",
  ]);
});

it("ручной выбор и изменение установленного lock-файла заставляют проверить заново", () => {
  setup();
  expect(run().status).toBe(0);
  expect(run(["example.test.ts"]).status).toBe(0);
  expect(calls().at(-1)).toEqual(["run", "--allowOnly=false", "example.test.ts"]);
  expect(run().status).toBe(0);
  put("node_modules/.pnpm/lock.yaml", "another lock\n");
  expect(run().status).toBe(0);
  expect(calls()).toHaveLength(4);
});
