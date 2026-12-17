import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 960, height: 540 } });

test("проверочная карта дорог и трудной местности запускает рельеф сцены", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });

  await page.goto("", { waitUntil: "networkidle" });
  const mapPicker = page.getByRole("combobox", { name: "Карта" });
  await mapPicker.selectOption({ label: "Пути/рельеф" });
  const terrainOption = mapPicker.locator('option[value="20"]');
  await expect(terrainOption).toHaveText("Пути/рельеф");
  await expect(terrainOption).toHaveAttribute("aria-label", "дороги и трудная местность");
  await expect(page.locator(".new-game-confirmation-dialog .dialog-text")).toContainText(
    "Карта: дороги и трудная местность",
  );
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();

  await expect(mapPicker).toHaveValue("20");
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  await expect
    .poll(() => canvas.evaluate((element) => element.width > 0 && element.height > 0))
    .toBe(true);
  expect(errors).toEqual([]);
});
