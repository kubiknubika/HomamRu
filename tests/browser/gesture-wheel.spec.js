import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });

async function ready(page) {
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
}

test("колесо во время нажатия мыши не выбирает клетку", async ({ page }) => {
  await ready(page);
  await page.mouse.move(432, 260);
  await page.mouse.down();
  await page.mouse.wheel(0, 50);
  await page.mouse.up();
  await page.mouse.click(432, 260);
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await page.mouse.click(432, 260);
  await expect(page.getByRole("button", { name: "Ждать", exact: true })).toBeVisible({
    timeout: 30000,
  });
});

test("колесо во время касания не выбирает клетку", async ({ page }) => {
  await ready(page);
  await page.mouse.move(432, 260);
  const client = await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 432, y: 260, id: 1 }],
  });
  await page.mouse.wheel(0, 50);
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await client.detach();
  const canvas = page.locator("canvas");
  await canvas.tap({ position: { x: 432, y: 260 } });
  await page.waitForTimeout(1000);
  await expect(page.getByText("Запас хода: 1000 из 1000", { exact: true })).toBeVisible();
  await canvas.tap({ position: { x: 432, y: 260 } });
  await expect(page.getByRole("button", { name: "Ждать", exact: true })).toBeVisible({
    timeout: 30000,
  });
});
