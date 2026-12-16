import { expect, test } from "@playwright/test";

async function click(locator, input) {
  return input === "touch" ? locator.tap() : locator.click();
}

for (const input of ["mouse", "touch"]) {
  test.describe(`ввод ${input}`, () => {
    test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });

    test("действия в настройках не выбирают клетки под окном", async ({ page }) => {
      await page.goto("", { waitUntil: "networkidle" });
      const movement = page.getByText("Запас хода: 1000 из 1000", { exact: true });
      await expect(movement).toBeVisible();
      await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
      await click(page.getByRole("button", { name: "Меню", exact: true }), input);
      await click(page.getByRole("button", { name: "Настройки игры", exact: true }), input);
      const settings = page.getByRole("dialog", { name: "Настройки игры" });
      const mute = settings.getByLabel("Выключить музыку");
      await click(mute, input);
      await click(mute, input);
      await click(settings.getByRole("button", { name: "Готово", exact: true }), input);
      await expect(
        page.getByRole("button", { name: "Вернуться в игру", exact: true }),
      ).toBeVisible();
      await click(page.getByRole("button", { name: "Вернуться в игру", exact: true }), input);
      // Ход героя анимируется, поэтому проверяем и после времени, нужного для его начала.
      await page.waitForTimeout(1500);
      await expect(movement).toBeVisible();
      await expect(page.getByRole("button", { name: "Меню", exact: true })).toBeVisible();
    });
  });
}

test("выбор клетки на самой карте по-прежнему двигает героя", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
  const canvas = page.locator("canvas");
  await canvas.click({ position: { x: 432, y: 260 } });
  await canvas.click({ position: { x: 432, y: 260 } });
  await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
});

test("отпускание начатого на карте жеста над открывшимся окном отменяет выбор", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
  const canvas = page.locator("canvas");
  await page.mouse.move(432, 260);
  await page.mouse.down();
  // Окно открылось во время жеста: release уже попадёт в затемнение, а не в canvas.
  await page
    .getByRole("button", { name: "Меню", exact: true })
    .evaluate((button) => button.click());
  await page.mouse.up();
  await page.getByRole("button", { name: "Вернуться в игру", exact: true }).click();
  await canvas.click({ position: { x: 432, y: 260 } });
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await canvas.click({ position: { x: 432, y: 260 } });
  await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
});

test.describe("отмена касания системой", () => {
  test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  test("touchcancel не выбирает клетку и не мешает следующему касанию", async ({ page }) => {
    await page.goto("", { waitUntil: "networkidle" });
    await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
    const client = await page.context().newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 432, y: 260 }],
    });
    await client.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await client.detach();
    const canvas = page.locator("canvas");
    await canvas.tap({ position: { x: 432, y: 260 } });
    await page.waitForTimeout(1000);
    await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
    await canvas.tap({ position: { x: 432, y: 260 } });
    await expect(page.getByText(/Запас хода: (?!1000)/)).toBeVisible({ timeout: 15000 });
  });
});
