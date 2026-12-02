import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error Скрипт выполняется напрямую Node без TypeScript.
import { uncoveredAssets } from "../../../scripts/check-asset-licenses.mjs";

describe("покрытие лицензиями ассетов", () => {
  it("проверяет файлы, каталоги, вложенные файлы и пустую папку", () => {
    const root = mkdtempSync(join(tmpdir(), "homam-assets-"));
    try {
      expect(uncoveredAssets(root, "")).toEqual([]);
      const dir = join(root, "packages/client/public/assets/guards");
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "boar.png"), "test");
      const path = "packages/client/public/assets/guards/boar.png";
      expect(uncoveredAssets(root, "")).toEqual([path]);
      expect(
        uncoveredAssets(
          root,
          "| `packages/client/public/assets/guards` | источник | автор | CC BY-SA 4.0 |\n",
        ),
      ).toEqual([]);
      expect(uncoveredAssets(root, `| \`${path}\` | источник | автор | CC BY-SA 4.0 |\n`)).toEqual(
        [],
      );
      expect(
        uncoveredAssets(
          root,
          "| `packages/client/public/assets/guard` | источник | автор | CC |\n",
        ),
      ).toEqual([path]);
      expect(
        uncoveredAssets(root, "| `packages/client/public/assets/guards` | источник | автор |  |\n"),
      ).toEqual([path]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
