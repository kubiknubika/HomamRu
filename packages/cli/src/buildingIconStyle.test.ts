import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("буква заглушки не просвечивает через прозрачное изображение постройки", () => {
  const styles = readFileSync(new URL("../../client/src/styles.css", import.meta.url), "utf8");
  expect(styles).toMatch(
    /\.building-icon:has\(img:not\(\[hidden\]\)\)\s*\{\s*color:\s*transparent;/,
  );
});
