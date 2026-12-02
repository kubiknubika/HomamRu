/** Каждый файл игровых ассетов должен быть покрыт строкой таблицы docs/licenses.md. */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export function uncoveredAssets(root, licenses) {
  const base = resolve(root, "packages/client/public/assets");
  const covered = licenses.split("\n").flatMap((line) => {
    const cells = line.split("|").map((cell) => cell.trim());
    const match = /^`(packages\/client\/public\/assets\/[^`]+)`$/.exec(cells[1] ?? "");
    return match?.[1] && cells[2] && cells[3] && cells[4] ? [match[1]] : [];
  });
  function files(dir) {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT" && dir === base) return [];
      throw error;
    }
    return entries.flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return files(path);
      return [relative(root, path).split(sep).join("/")];
    });
  }
  return files(base).filter(
    (path) =>
      !covered.some((item) => path === item || path.startsWith(`${item.replace(/\/$/, "")}/`)),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(import.meta.dirname, "..");
  const missing = uncoveredAssets(root, readFileSync(join(root, "docs/licenses.md"), "utf8"));
  if (missing.length > 0) {
    process.stderr.write(`Нет записи лицензии для ассетов:\n${missing.join("\n")}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write("Лицензии игровых ассетов: каждый файл покрыт таблицей.\n");
  }
}
