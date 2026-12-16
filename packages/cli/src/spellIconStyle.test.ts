import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("рисунок закрывает букву заглушки, а при ошибке скрывается", () => {
  const styles = readFileSync(new URL("../../client/src/styles.css", import.meta.url), "utf8");
  expect(styles).toMatch(/\.spell-icon img\s*\{[^}]*background:\s*#25291f;/);
  expect(styles).toMatch(/\.spell-icon img\[hidden\]\s*\{\s*display:\s*none;/);
});
