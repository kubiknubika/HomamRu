import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });

async function mapReady(page) {
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
}
async function touch(client, type, points) {
  await client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
}
async function battleReady(page) {
  await mapReady(page);
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Проверочный бой", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ждать", exact: true })).toBeEnabled({
    timeout: 30000,
  });
  const client = await page.context().newCDPSession(page);
  const inspected = page.locator(".battle-inspected");
  await expect
    .poll(
      async () => {
        await touch(client, "touchStart", [{ x: 46, y: 324, id: 8 }]);
        // При низкой частоте кадров осмотр может появиться позже 1,5 секунды.
        const ready = await inspected.waitFor({ state: "visible", timeout: 8000 }).then(
          () => true,
          () => false,
        );
        await touch(client, "touchEnd", []);
        return ready;
      },
      { timeout: 30000, intervals: [300] },
    )
    .toBe(true);
  await client.detach();
  await page.locator("canvas").tap({ position: { x: 200, y: 324 } });
  await expect(inspected).toHaveCount(0);
}

test("движение с возвращением в бою не выбирает клетку", async ({ page }) => {
  test.setTimeout(90000);
  await battleReady(page);
  const client = await page.context().newCDPSession(page);
  await touch(client, "touchStart", [{ x: 292, y: 324, id: 1 }]);
  await touch(client, "touchMove", [{ x: 330, y: 324, id: 1 }]);
  await touch(client, "touchMove", [{ x: 292, y: 324, id: 1 }]);
  await touch(client, "touchEnd", []);
  await client.detach();
  const canvas = page.locator("canvas");
  await canvas.tap({ position: { x: 292, y: 324 } });
  await page.waitForTimeout(1800);
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  const journal = page
    .locator(".dialog")
    .filter({ has: page.getByText("Журнал боя", { exact: true }) });
  await expect(journal).not.toContainText("перемещается");
  await journal.getByRole("button", { name: "Закрыть", exact: true }).click();
  await canvas.tap({ position: { x: 292, y: 324 } });
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  await expect(journal).toContainText("перемещается", { timeout: 15000 });
});

test("изменение размера экрана прерывает касание карты", async ({ page }) => {
  await mapReady(page);
  const client = await page.context().newCDPSession(page);
  await touch(client, "touchStart", [{ x: 432, y: 260, id: 1 }]);
  await page.setViewportSize({ width: 1200, height: 720 });
  const canvas = page.locator("canvas");
  await expect
    .poll(() => canvas.evaluate((element) => element.width), { timeout: 15000 })
    .toBe(1200);
  await touch(client, "touchEnd", []);
  await client.detach();
  await canvas.tap({ position: { x: 432, y: 260 } });
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await canvas.tap({ position: { x: 432, y: 260 } });
  await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
});

test("сдвиг и возврат не запускают удержание в бою", async ({ page }) => {
  test.setTimeout(90000);
  await battleReady(page);
  const client = await page.context().newCDPSession(page);
  await Promise.all([
    touch(client, "touchStart", [{ x: 46, y: 324, id: 1 }]),
    touch(client, "touchMove", [{ x: 90, y: 324, id: 1 }]),
  ]);
  await touch(client, "touchMove", [{ x: 46, y: 324, id: 1 }]);
  await page.waitForTimeout(1500);
  await expect(page.locator(".battle-inspected")).toHaveCount(0);
  await touch(client, "touchEnd", []);
  await touch(client, "touchStart", [{ x: 46, y: 324, id: 2 }]);
  await expect(page.locator(".battle-inspected")).toBeVisible({ timeout: 15000 });
  await touch(client, "touchEnd", []);
  await client.detach();
});

test("изменение размера экрана прерывает касание в бою", async ({ page }) => {
  test.setTimeout(90000);
  await battleReady(page);
  const client = await page.context().newCDPSession(page);
  await touch(client, "touchStart", [{ x: 292, y: 324, id: 1 }]);
  await page.setViewportSize({ width: 1200, height: 720 });
  const canvas = page.locator("canvas");
  await expect
    .poll(() => canvas.evaluate((element) => element.width), { timeout: 15000 })
    .toBe(1200);
  await touch(client, "touchEnd", []);
  await client.detach();
  await canvas.tap({ position: { x: 292, y: 324 } });
  await page.waitForTimeout(1800);
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  const journal = page
    .locator(".dialog")
    .filter({ has: page.getByText("Журнал боя", { exact: true }) });
  await expect(journal).not.toContainText("перемещается");
  await journal.getByRole("button", { name: "Закрыть", exact: true }).click();
  await canvas.tap({ position: { x: 292, y: 324 } });
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  await expect(journal).toContainText("перемещается", { timeout: 15000 });
});

test("изменение размера при щипке не мешает следующему выбору карты", async ({ page }) => {
  await mapReady(page);
  const client = await page.context().newCDPSession(page);
  const first = { x: 432, y: 260, id: 1 };
  const second = { x: 460, y: 260, id: 2 };
  await touch(client, "touchStart", [first, second]);
  await page.setViewportSize({ width: 1200, height: 720 });
  const canvas = page.locator("canvas");
  await expect
    .poll(() => canvas.evaluate((element) => element.width), { timeout: 15000 })
    .toBe(1200);
  await touch(client, "touchEnd", []);
  await client.detach();
  await canvas.tap({ position: { x: 432, y: 260 } });
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await canvas.tap({ position: { x: 432, y: 260 } });
  await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
});

test("изменение размера отменяет удержание в бою", async ({ page }) => {
  test.setTimeout(90000);
  await battleReady(page);
  const client = await page.context().newCDPSession(page);
  await touch(client, "touchStart", [{ x: 46, y: 324, id: 1 }]);
  await page.setViewportSize({ width: 1200, height: 720 });
  const canvas = page.locator("canvas");
  await expect
    .poll(() => canvas.evaluate((element) => element.width), { timeout: 15000 })
    .toBe(1200);
  await page.waitForTimeout(1500);
  await expect(page.locator(".battle-inspected")).toHaveCount(0);
  await touch(client, "touchEnd", []);
  await touch(client, "touchStart", [{ x: 46, y: 324, id: 2 }]);
  await expect(page.locator(".battle-inspected")).toBeVisible({ timeout: 15000 });
  await touch(client, "touchEnd", []);
  await client.detach();
});
