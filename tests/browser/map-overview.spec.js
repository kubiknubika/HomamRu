import { expect, test } from "@playwright/test";

const sizes = [
  { width: 960, height: 540 },
  { width: 480, height: 320 },
  { width: 320, height: 320 },
];

for (const viewport of sizes) {
  test.describe(`обзор карты ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true });

    test("видимая область, переход мышью/касанием и управление с клавиатуры", async ({ page }) => {
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
      });

      await page.goto("", { waitUntil: "networkidle" });
      const opener = page.getByRole("button", { name: "Обзор карты", exact: true });
      await expect(opener).toBeVisible();
      await opener.focus();
      await page.keyboard.press("Enter");

      const dialog = page.getByRole("dialog", { name: /^Обзор карты — / });
      const svg = dialog.locator(".map-overview-svg");
      const camera = dialog.locator("[data-testid='map-overview-camera']");
      const target = dialog.locator("[data-testid='map-overview-target']");
      const position = dialog.locator(".map-overview-position");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Закрыть", exact: true })).toBeFocused();
      await expect(svg).toBeVisible();
      await expect(camera).toBeVisible();
      await expect(dialog.locator(".map-overview-key")).toContainText("видимая область");
      await expect(dialog.locator(".map-overview-counts")).toContainText("Известные герои:");

      const mapSize = await svg.evaluate((element) => ({
        width: element.viewBox.baseVal.width,
        height: element.viewBox.baseVal.height,
      }));
      await expect(dialog.locator("[data-terrain]")).toHaveCount(mapSize.width * mapSize.height);
      const unknownTerrain = svg.locator('[data-terrain="unknown"]').first();
      await expect(unknownTerrain).toHaveCSS("fill", "rgb(61, 75, 88)");
      if (viewport.width <= 560 && viewport.height <= 400) {
        await expect(unknownTerrain).toHaveCSS("stroke", "rgb(53, 65, 75)");
        await expect(unknownTerrain).toHaveCSS("stroke-width", "0.035px");
      }

      const layout = await dialog.evaluate((element) => {
        const map = element.querySelector(".map-overview-svg").getBoundingClientRect();
        const stage = element.querySelector(".map-overview-stage").getBoundingClientRect();
        return {
          mapWidth: map.width,
          mapHeight: map.height,
          stageWidth: stage.width,
          stageHeight: stage.height,
          stageScrollHeight: element.querySelector(".map-overview-stage").scrollHeight,
          dialogWidth: element.clientWidth,
          dialogScrollWidth: element.scrollWidth,
        };
      });
      expect(layout.mapWidth).toBeGreaterThan(100);
      expect(layout.mapWidth).toBeLessThanOrEqual(layout.stageWidth);
      expect(layout.mapHeight).toBeLessThanOrEqual(layout.stageHeight + 1);
      expect(layout.stageScrollHeight).toBeLessThanOrEqual(layout.stageHeight + 1);
      expect(layout.dialogScrollWidth).toBeLessThanOrEqual(layout.dialogWidth + 1);

      await svg.focus();
      const initialCell = Number(await target.getAttribute("x"));
      const initialRow = Number(await target.getAttribute("y"));
      await page.keyboard.press("ArrowRight");
      await expect(target).toHaveAttribute("x", String(initialCell + 1));
      await expect(position).toContainText(`Клетка ${initialCell + 2}, ${initialRow + 1}`);
      await page.keyboard.press("Enter");
      await expect(dialog.locator(".map-overview-instructions")).toContainText(
        "Обзор перемещён к клетке",
      );

      const oldCamera = {
        x: Number(await camera.getAttribute("x")),
        y: Number(await camera.getAttribute("y")),
      };
      const svgBox = await svg.boundingBox();
      if (svgBox === null) throw new Error("Не удалось определить область обзорной карты");
      await svg.tap({ position: { x: svgBox.width * 0.86, y: svgBox.height * 0.86 } });
      await expect
        .poll(() =>
          Promise.all([camera.getAttribute("x"), camera.getAttribute("y")]).then(
            ([x, y]) => Math.abs(Number(x) - oldCamera.x) + Math.abs(Number(y) - oldCamera.y),
          ),
        )
        .toBeGreaterThan(0.5);
      expect(Number(await target.getAttribute("x"))).toBeGreaterThan(mapSize.width * 0.7);

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
      expect(errors).toEqual([]);
    });
  });
}
