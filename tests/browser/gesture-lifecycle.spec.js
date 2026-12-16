import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });

async function startMap(page) {
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
  await page.bringToFront();
}

async function switchAwayAndBack(page) {
  // В headless Chromium выбор другой вкладки не гарантирует событие blur;
  // здесь имитируем события окна, а не утверждаем, что свернули устройство.
  await page.evaluate(() => {
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));
  });
}

test("отпускание после потери фокуса не выбирает карту", async ({ page }) => {
  await startMap(page);
  await page.mouse.move(432, 260);
  await page.mouse.down();
  await switchAwayAndBack(page);
  await page.mouse.up();
  const canvas = page.locator("canvas");
  await canvas.click({ position: { x: 432, y: 260 } });
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await canvas.click({ position: { x: 432, y: 260 } });
  await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
});

async function visibilityCycle(page, kind) {
  await page.evaluate((event) => {
    if (event === "hidden") {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
      Object.defineProperty(document, "hidden", { configurable: true, value: false });
      document.dispatchEvent(new Event("visibilitychange"));
      delete document.hidden;
    } else {
      window.dispatchEvent(new Event("blur"));
      window.dispatchEvent(new Event("focus"));
    }
  }, kind);
}

async function touch(client, type, points) {
  await client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
}

for (const kind of ["blur", "hidden"]) {
  test(`прерывание двух пальцев карты: ${kind}`, async ({ page }) => {
    await startMap(page);
    const client = await page.context().newCDPSession(page);
    const first = { x: 432, y: 260, id: 1 };
    const second = { x: 460, y: 260, id: 2 };
    await touch(client, "touchStart", [first]);
    await touch(client, "touchStart", [first, second]);
    await visibilityCycle(page, kind);
    await touch(client, "touchEnd", [second]);
    await touch(client, "touchEnd", []);
    await client.detach();
    const canvas = page.locator("canvas");
    await canvas.tap({ position: { x: 432, y: 260 } });
    await page.waitForTimeout(1000);
    await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
    await canvas.tap({ position: { x: 432, y: 260 } });
    await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
  });
}

async function battleReady(page) {
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Проверочный бой", exact: true }).click();
  await waitForBattleField(page);
}

async function waitForBattleField(page) {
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

for (const kind of ["blur", "hidden"]) {
  test(`прерывание удержания и выбора в бою: ${kind}`, async ({ page }) => {
    test.setTimeout(90_000);
    await startMap(page);
    await battleReady(page);
    const client = await page.context().newCDPSession(page);
    // Потеря фокуса происходит в том же touchstart, до таймера удержания.
    await page.locator("canvas").evaluate((canvas, event) => {
      canvas.addEventListener(
        "touchstart",
        () => {
          if (event === "hidden") {
            Object.defineProperty(document, "hidden", { configurable: true, value: true });
            document.dispatchEvent(new Event("visibilitychange"));
            Object.defineProperty(document, "hidden", { configurable: true, value: false });
            document.dispatchEvent(new Event("visibilitychange"));
            delete document.hidden;
          } else {
            window.dispatchEvent(new Event("blur"));
            window.dispatchEvent(new Event("focus"));
          }
        },
        { once: true },
      );
    }, kind);
    await touch(client, "touchStart", [{ x: 46, y: 324, id: 1 }]);
    await page.waitForTimeout(1200);
    await touch(client, "touchEnd", []);
    await expect(page.locator(".battle-inspected")).toHaveCount(0);
    await touch(client, "touchStart", [{ x: 292, y: 324, id: 2 }]);
    await visibilityCycle(page, kind);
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
}

test("смена карты на бой во время касания не оставляет старый жест", async ({ page }) => {
  test.setTimeout(90_000);
  await startMap(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const client = await page.context().newCDPSession(page);
  await touch(client, "touchStart", [{ x: 432, y: 260, id: 1 }]);
  await page
    .getByRole("button", { name: "Меню", exact: true })
    .evaluate((button) => button.click());
  await page
    .getByRole("button", { name: "Проверочный бой", exact: true })
    .evaluate((button) => button.click());
  await expect(page.getByRole("button", { name: "Ждать", exact: true })).toBeEnabled({
    timeout: 30000,
  });
  await touch(client, "touchEnd", []);
  await client.detach();
  await waitForBattleField(page);
  await visibilityCycle(page, "blur");
  await visibilityCycle(page, "hidden");
  const canvas = page.locator("canvas");
  await canvas.tap({ position: { x: 292, y: 324 } });
  await canvas.tap({ position: { x: 292, y: 324 } });
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  const journal = page
    .locator(".dialog")
    .filter({ has: page.getByText("Журнал боя", { exact: true }) });
  await expect(journal).toContainText("перемещается", { timeout: 15000 });
  expect(errors).toEqual([]);
});
