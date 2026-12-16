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
        await page.waitForTimeout(1500);
        const ready = await inspected.isVisible();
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

async function assertBattleNotMoved(page) {
  await page.waitForTimeout(1800);
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  const journal = page
    .locator(".dialog")
    .filter({ has: page.getByText("Журнал боя", { exact: true }) });
  await expect(journal).not.toContainText("перемещается");
  await journal.getByRole("button", { name: "Закрыть", exact: true }).click();
}

test("два пальца в бою не выбирают клетку и следующее касание работает", async ({ page }) => {
  test.setTimeout(90_000);
  await battleReady(page);
  const client = await page.context().newCDPSession(page);
  const first = { x: 292, y: 324, id: 1 };
  const second = { x: 330, y: 324, id: 2 };
  await touch(client, "touchStart", [first]);
  await touch(client, "touchStart", [first, second]);
  await touch(client, "touchEnd", [second]);
  await touch(client, "touchEnd", []);
  await client.detach();
  const canvas = page.locator("canvas");
  await canvas.tap({ position: { x: 292, y: 324 } });
  await assertBattleNotMoved(page);
  await canvas.tap({ position: { x: 292, y: 324 } });
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  await expect(
    page.locator(".dialog").filter({ has: page.getByText("Журнал боя", { exact: true }) }),
  ).toContainText("перемещается", { timeout: 15000 });
});

for (const button of ["right", "middle"]) {
  test(`${button} кнопка мыши не выбирает карту`, async ({ page }) => {
    await mapReady(page);
    const canvas = page.locator("canvas");
    await canvas.click({ button, position: { x: 432, y: 260 } });
    await canvas.click({ position: { x: 432, y: 260 } });
    await page.waitForTimeout(1000);
    await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
    await canvas.click({ position: { x: 432, y: 260 } });
    await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
  });
}

test("удержание двух пальцев в бою не осматривает отряд", async ({ page }) => {
  test.setTimeout(90_000);
  await battleReady(page);
  const client = await page.context().newCDPSession(page);
  await touch(client, "touchStart", [
    { x: 46, y: 324, id: 1 },
    { x: 100, y: 324, id: 2 },
  ]);
  await page.waitForTimeout(2000);
  await expect(page.locator(".battle-inspected")).toHaveCount(0);
  await touch(client, "touchEnd", []);
  await touch(client, "touchStart", [{ x: 46, y: 324, id: 3 }]);
  await expect(page.locator(".battle-inspected")).toBeVisible({ timeout: 15000 });
  await touch(client, "touchEnd", []);
  await client.detach();
});

test("три пальца и повторное касание карты не выбирают клетку", async ({ page }) => {
  await mapReady(page);
  const client = await page.context().newCDPSession(page);
  const first = { x: 432, y: 260, id: 1 };
  const second = { x: 460, y: 260, id: 2 };
  const third = { x: 490, y: 260, id: 3 };
  await page.evaluate(() => {
    window.gestureTouches = [];
    for (const name of ["touchstart", "touchend"]) {
      document.addEventListener(
        name,
        (event) => {
          window.gestureTouches = Array.from(event.touches, (item) => item.identifier).toSorted(
            (a, b) => a - b,
          );
        },
        { capture: true },
      );
    }
  });
  await touch(client, "touchStart", [first, second, third]);
  // В CDP touchEnd перечисляет отпущенные указатели, а не оставшиеся.
  await touch(client, "touchEnd", [first, second]);
  expect(await page.evaluate(() => window.gestureTouches)).toEqual([3]);
  await touch(client, "touchStart", [third, first]);
  expect(await page.evaluate(() => window.gestureTouches)).toEqual([1, 3]);
  await touch(client, "touchEnd", [first]);
  expect(await page.evaluate(() => window.gestureTouches)).toEqual([3]);
  await touch(client, "touchEnd", []);
  await client.detach();
  const canvas = page.locator("canvas");
  await canvas.tap({ position: { x: 432, y: 260 } });
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await canvas.tap({ position: { x: 432, y: 260 } });
  await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
});

test("правая кнопка в бою не выбирает клетку", async ({ page }) => {
  test.setTimeout(90_000);
  await battleReady(page);
  const canvas = page.locator("canvas");
  await canvas.click({ button: "right", position: { x: 292, y: 324 } });
  await canvas.click({ position: { x: 292, y: 324 } });
  await assertBattleNotMoved(page);
  await canvas.click({ position: { x: 292, y: 324 } });
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  await expect(
    page.locator(".dialog").filter({ has: page.getByText("Журнал боя", { exact: true }) }),
  ).toContainText("перемещается", { timeout: 15000 });
});

test("вторая кнопка мыши отменяет начатое нажатие карты", async ({ page }) => {
  await mapReady(page);
  await page.mouse.move(432, 260);
  await page.mouse.down({ button: "left" });
  await page.mouse.down({ button: "right" });
  await page.mouse.up({ button: "right" });
  await page.mouse.up({ button: "left" });
  const canvas = page.locator("canvas");
  await canvas.click({ position: { x: 432, y: 260 } });
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await canvas.click({ position: { x: 432, y: 260 } });
  await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
});
