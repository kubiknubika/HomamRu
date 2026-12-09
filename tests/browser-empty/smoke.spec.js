import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 480, height: 320 } });

test("карта, город и бой работают без каталога ассетов", async ({ page }) => {
  const requests = [];
  const errors = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/demo/assets/") && path.slice("/demo/assets/".length).includes("/"))
      requests.push(request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Обозначения", exact: true }).click();
  const legend = page.getByRole("dialog", { name: "Обозначения", exact: true });
  await legend.getByRole("button", { name: "Существа", exact: true }).click();
  await legend.getByRole("searchbox", { name: "Поиск существа" }).fill("Ополченец");
  await expect(legend.getByRole("status")).toContainText("Найдено: 1");
  await expect(legend.locator(".legend-art")).toHaveCount(0);
  await legend.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const town = page.locator(".town");
  const recruit = town.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect(recruit).toContainText("ждёт найма: 13");
  await expect(town.locator(".town-top .hud-resource-gold")).toContainText("19940");
  await town.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Настройки игры" });
  await settings.getByLabel("Музыка:", { exact: false }).fill("25");
  await settings.getByLabel("Выключить эффекты").check();
  await settings.getByRole("button", { name: "Готово", exact: true }).click();
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  await expect(settings.getByLabel("Музыка:", { exact: false })).toHaveValue("25");
  await expect(settings.getByLabel("Выключить эффекты")).toBeChecked();
  await settings.getByRole("button", { name: "Готово", exact: true }).click();
  await page.getByRole("button", { name: "Проверочный бой", exact: true }).click();
  const wait = page.getByRole("button", { name: "Ждать", exact: true });
  await expect(wait).toBeEnabled({ timeout: 30_000 });
  await page.getByRole("button", { name: "Обозначения", exact: true }).click();
  const help = page.getByRole("dialog", { name: "Обозначения боя" });
  await expect(help.locator(".battle-legend-cell img")).toHaveCount(0);
  await expect(help).toContainText("Препятствие: пройти нельзя.");
  await help.getByRole("button", { name: "Закрыть", exact: true }).click();
  await wait.click();
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  await expect(
    page.locator(".dialog").filter({ has: page.getByText("Журнал боя", { exact: true }) }),
  ).toContainText("Сокол (ваш) ждёт");
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test.describe("прерванное касание без ассетов", () => {
  test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });

  test("окно отменяет жест, после него герой может идти", async ({ page }) => {
    const assets = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/demo/assets/") && path.slice("/demo/assets/".length).includes("/"))
        assets.push(request.url());
    });
    await page.goto("", { waitUntil: "networkidle" });
    await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
    const client = await page.context().newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 432, y: 260 }],
    });
    await page
      .getByRole("button", { name: "Меню", exact: true })
      .evaluate((button) => button.click());
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await client.detach();
    await page.getByRole("button", { name: "Вернуться в игру", exact: true }).click();
    const canvas = page.locator("canvas");
    await canvas.tap({ position: { x: 432, y: 260 } });
    await page.waitForTimeout(1000);
    await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
    await canvas.tap({ position: { x: 432, y: 260 } });
    await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
    expect(assets).toEqual([]);
  });
});
