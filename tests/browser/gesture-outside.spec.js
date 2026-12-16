import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });

async function mapReady(page) {
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
}

async function touch(client, type, points) {
  await client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
}

async function overlayAt(page, left, top) {
  await page.evaluate(
    ({ x, y }) => {
      const overlay = document.createElement("div");
      overlay.id = "test-gesture-overlay";
      Object.assign(overlay.style, {
        position: "fixed",
        left: `${x}px`,
        top: `${y}px`,
        width: "35px",
        height: "35px",
        zIndex: "99999",
      });
      document.body.appendChild(overlay);
    },
    { x: left, y: top },
  );
}

test("палец ушёл под интерфейс и вернулся: карта не выбирает клетку", async ({ page }) => {
  await mapReady(page);
  await overlayAt(page, 460, 255);
  expect(await page.evaluate(() => document.elementFromPoint(432, 260)?.tagName)).toBe("CANVAS");
  expect(await page.evaluate(() => document.elementFromPoint(470, 260)?.id)).toBe(
    "test-gesture-overlay",
  );
  const client = await page.context().newCDPSession(page);
  await touch(client, "touchStart", [{ x: 432, y: 260, id: 1 }]);
  await touch(client, "touchMove", [{ x: 470, y: 260, id: 1 }]);
  await touch(client, "touchMove", [{ x: 432, y: 260, id: 1 }]);
  await touch(client, "touchEnd", []);
  await client.detach();
  await page.locator("#test-gesture-overlay").evaluate((el) => el.remove());
  const canvas = page.locator("canvas");
  await canvas.tap({ position: { x: 432, y: 260 } });
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await canvas.tap({ position: { x: 432, y: 260 } });
  await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
});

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

test("палец ушёл под соседний элемент: удержание боя отменяется", async ({ page }) => {
  test.setTimeout(90000);
  await battleReady(page);
  await overlayAt(page, 75, 315);
  expect(await page.evaluate(() => document.elementFromPoint(46, 324)?.tagName)).toBe("CANVAS");
  expect(await page.evaluate(() => document.elementFromPoint(85, 324)?.id)).toBe(
    "test-gesture-overlay",
  );
  const client = await page.context().newCDPSession(page);
  await Promise.all([
    touch(client, "touchStart", [{ x: 46, y: 324, id: 1 }]),
    touch(client, "touchMove", [{ x: 85, y: 324, id: 1 }]),
  ]);
  await page.waitForTimeout(1500);
  await expect(page.locator(".battle-inspected")).toHaveCount(0);
  await touch(client, "touchEnd", []);
  await page.locator("#test-gesture-overlay").evaluate((el) => el.remove());
  await touch(client, "touchStart", [{ x: 46, y: 324, id: 2 }]);
  await expect(page.locator(".battle-inspected")).toBeVisible({ timeout: 15000 });
  await touch(client, "touchEnd", []);
  await client.detach();
});

test("курсор ушёл под соседний элемент: удержание боя отменяется", async ({ page }) => {
  test.setTimeout(90000);
  await battleReady(page);
  await overlayAt(page, 75, 315);
  await page.mouse.move(46, 324);
  const client = await page.context().newCDPSession(page);
  // Отправляем оба события вместе, не ожидая сетевой поездки между ними:
  // иначе при нагрузке удержание успевает сработать до движения.
  await Promise.all([
    client.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: 46,
      y: 324,
      button: "left",
      buttons: 1,
      clickCount: 1,
    }),
    client.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: 85,
      y: 324,
      button: "none",
      buttons: 1,
    }),
  ]);
  await page.waitForTimeout(1500);
  await expect(page.locator(".battle-inspected")).toHaveCount(0);
  await client.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: 85,
    y: 324,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
  await client.detach();
  await page.locator("#test-gesture-overlay").evaluate((el) => el.remove());
  await page.mouse.move(46, 324);
  await page.mouse.down();
  await expect(page.locator(".battle-inspected")).toBeVisible({ timeout: 15000 });
  await page.mouse.up();
});

test("перемещение пальца на кнопку журнала отменяет удержание боя", async ({ page }) => {
  test.setTimeout(90000);
  await battleReady(page);
  const button = page.getByRole("button", { name: "Журнал", exact: true });
  const rect = await button.boundingBox();
  expect(rect).not.toBeNull();
  const target = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, id: 1 };
  expect(
    await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest("button")?.textContent,
      target,
    ),
  ).toContain("Журнал");
  const client = await page.context().newCDPSession(page);
  await Promise.all([
    touch(client, "touchStart", [{ x: 46, y: 324, id: 1 }]),
    touch(client, "touchMove", [target]),
  ]);
  await page.waitForTimeout(1500);
  await expect(page.locator(".battle-inspected")).toHaveCount(0);
  await touch(client, "touchEnd", []);
  await client.detach();
  await button.click();
  await expect(page.getByText("Журнал боя", { exact: true })).toBeVisible();
});
