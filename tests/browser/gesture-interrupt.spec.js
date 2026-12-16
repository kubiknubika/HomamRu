import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });

async function mapReady(page) {
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
}

async function touch(client, type, points) {
  await client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
}

test("окно, открытое во время касания карты, отменяет жест", async ({ page }) => {
  await mapReady(page);
  const client = await page.context().newCDPSession(page);
  await touch(client, "touchStart", [{ x: 432, y: 260, id: 0 }]);
  await page
    .getByRole("button", { name: "Меню", exact: true })
    .evaluate((button) => button.click());
  await touch(client, "touchEnd", []);
  await client.detach();
  await page.getByRole("button", { name: "Вернуться в игру", exact: true }).click();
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
  await page.waitForLoadState("networkidle");
  // Кнопки React появляются раньше поля Phaser; проверяем именно готовность поля.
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

for (const action of ["cancel", "overlay"]) {
  test(`прерванное касание в бою не выбирает клетку: ${action}`, async ({ page }) => {
    test.setTimeout(90_000);
    await battleReady(page);
    const client = await page.context().newCDPSession(page);
    await touch(client, "touchStart", [{ x: 292, y: 324, id: 0 }]);
    if (action === "overlay") {
      await page
        .getByRole("button", { name: "Журнал", exact: true })
        .evaluate((button) => button.click());
      await touch(client, "touchEnd", []);
      await page
        .locator(".dialog")
        .filter({ has: page.getByText("Журнал боя", { exact: true }) })
        .getByRole("button", { name: "Закрыть", exact: true })
        .click();
    } else {
      await touch(client, "touchCancel", []);
    }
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

test("окно, открытое и закрытое до отпускания, всё равно отменяет касание", async ({ page }) => {
  await mapReady(page);
  const client = await page.context().newCDPSession(page);
  await touch(client, "touchStart", [{ x: 432, y: 260, id: 0 }]);
  await page
    .getByRole("button", { name: "Меню", exact: true })
    .evaluate((button) => button.click());
  await expect(page.getByRole("button", { name: "Вернуться в игру", exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Вернуться в игру", exact: true })
    .evaluate((button) => button.click());
  await expect(page.getByRole("button", { name: "Меню", exact: true })).toBeVisible();
  await touch(client, "touchEnd", []);
  await client.detach();
  const canvas = page.locator("canvas");
  await canvas.tap({ position: { x: 432, y: 260 } });
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await canvas.tap({ position: { x: 432, y: 260 } });
  await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
});

test("удержание карты под открывшимся окном не рассматривает объект", async ({ page }) => {
  await mapReady(page);
  const notes = page.locator(".hud-notes");
  const before = await notes.innerText();
  const client = await page.context().newCDPSession(page);
  await touch(client, "touchStart", [{ x: 432, y: 260, id: 0 }]);
  await page
    .getByRole("button", { name: "Меню", exact: true })
    .evaluate((button) => button.click());
  await page.waitForTimeout(900);
  await touch(client, "touchEnd", []);
  await page.getByRole("button", { name: "Вернуться в игру", exact: true }).click();
  await expect(notes).toHaveText(before);
  await touch(client, "touchStart", [{ x: 432, y: 260, id: 1 }]);
  await page.waitForTimeout(900);
  await touch(client, "touchEnd", []);
  await client.detach();
  await expect(notes).not.toHaveText(before);
});

test("два пальца без движения не выбирают клетку, затем одно касание работает", async ({
  page,
}) => {
  await mapReady(page);
  const client = await page.context().newCDPSession(page);
  const first = { x: 432, y: 260, id: 1 };
  const second = { x: 460, y: 260, id: 2 };
  await touch(client, "touchStart", [first]);
  await touch(client, "touchStart", [first, second]);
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

test("прерванный двумя пальцами жест не выбирает карту и следующее касание работает", async ({
  page,
}) => {
  await mapReady(page);
  const client = await page.context().newCDPSession(page);
  const first = { x: 432, y: 260, id: 1 };
  const second = { x: 460, y: 260, id: 2 };
  await touch(client, "touchStart", [first]);
  await touch(client, "touchStart", [first, second]);
  await page
    .getByRole("button", { name: "Меню", exact: true })
    .evaluate((button) => button.click());
  await touch(client, "touchEnd", [second]);
  await touch(client, "touchEnd", []);
  await client.detach();
  await page.getByRole("button", { name: "Вернуться в игру", exact: true }).click();
  const canvas = page.locator("canvas");
  await canvas.tap({ position: { x: 432, y: 260 } });
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await canvas.tap({ position: { x: 432, y: 260 } });
  await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
});

test("удержание под окном боя не осматривает отряд", async ({ page }) => {
  test.setTimeout(90_000);
  await battleReady(page);
  const inspected = page.locator(".battle-inspected");
  const client = await page.context().newCDPSession(page);
  // Сначала убеждаемся, что поле уже принимает удержание и клетка содержит отряд.
  await touch(client, "touchStart", [{ x: 46, y: 324, id: 1 }]);
  await expect(inspected).toBeVisible({ timeout: 15_000 });
  await touch(client, "touchEnd", []);
  await page.locator("canvas").tap({ position: { x: 292, y: 324 } });
  await expect(inspected).toHaveCount(0);

  // Окно появляется в том же событии, до того как может сработать таймер удержания.
  await page.getByRole("button", { name: "Журнал", exact: true }).evaluate((button) => {
    document
      .querySelector("canvas")
      .addEventListener("touchstart", () => button.click(), { once: true });
  });
  await touch(client, "touchStart", [{ x: 46, y: 324, id: 2 }]);
  await expect(page.getByText("Журнал боя", { exact: true })).toBeVisible();
  await page.waitForTimeout(2000);
  await touch(client, "touchEnd", []);
  const journal = page
    .locator(".dialog")
    .filter({ has: page.getByText("Журнал боя", { exact: true }) });
  await journal.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(inspected).toHaveCount(0);

  await touch(client, "touchStart", [{ x: 46, y: 324, id: 3 }]);
  await expect(inspected).toBeVisible({ timeout: 15_000 });
  await touch(client, "touchEnd", []);
  await client.detach();
});
