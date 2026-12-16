import { expect, test } from "@playwright/test";
import { installNativeStorage } from "./native-storage-helpers.js";
import { copies } from "./save-helpers.js";

const warning = "Не удалось записать сохранение. Игра продолжается без сохранения.";

test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });

test("отказ автосохранения во время боя виден сразу и не мешает следующему ходу", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (window.denyBattleSave && /^homamru-save-[01]\.txt$/.test(key)) {
        window.deniedBattleWrites = (window.deniedBattleWrites ?? 0) + 1;
        throw new Error("write denied");
      }
      return write.call(this, key, value);
    };
  });
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
  const canvas = page.locator("canvas");
  await canvas.tap({ position: { x: 432, y: 260 } });
  await canvas.tap({ position: { x: 432, y: 260 } });
  const wait = page.getByRole("button", { name: "Ждать", exact: true });
  await expect(wait).toBeEnabled({ timeout: 30000 });
  const before = await copies(page);
  await page.evaluate(() => {
    window.denyBattleSave = true;
  });
  await wait.click();
  await expect.poll(() => page.evaluate(() => window.deniedBattleWrites ?? 0)).toBeGreaterThan(0);
  await expect(page.getByText(warning, { exact: true })).toBeVisible();
  expect(await copies(page)).toEqual(before);
  await page
    .locator(".dialog")
    .filter({ hasText: warning })
    .getByRole("button", { name: "Закрыть", exact: true })
    .click();
  await expect(page.getByText(warning, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  const journal = page.locator(".dialog").filter({ hasText: "Журнал боя" });
  await expect(journal).toContainText("ждёт");
  await journal.getByRole("button", { name: "Закрыть", exact: true }).click();
  const defend = page.getByRole("button", { name: "Защищаться", exact: true });
  await expect(defend).toBeEnabled({ timeout: 30000 });
  await page.evaluate(() => {
    window.denyBattleSave = false;
  });
  await defend.click();
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  await expect(journal).toContainText("защищается");
  await expect(page.getByText(warning, { exact: true })).toHaveCount(0);
  await expect.poll(() => copies(page)).not.toEqual(before);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await expect(page.getByRole("button", { name: "Журнал", exact: true })).toBeVisible({
    timeout: 30000,
  });
});

test("запоздалый файловый отказ показывается поверх журнала боя", async ({ page }) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
  const canvas = page.locator("canvas");
  await canvas.tap({ position: { x: 432, y: 260 } });
  await canvas.tap({ position: { x: 432, y: 260 } });
  const wait = page.getByRole("button", { name: "Ждать", exact: true });
  await expect(wait).toBeEnabled({ timeout: 30000 });
  await page.evaluate(() => {
    window.deferNativeSaveWrites = true;
  });
  await wait.click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeSaveWrites.length)).toBe(1);
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  const journal = page.locator(".dialog").filter({ hasText: "Журнал боя" });
  await expect(journal).toBeVisible();
  await page.evaluate(() => {
    window.deferNativeSaveWrites = false;
    window.pendingNativeSaveWrites.shift().reject(new Error("write denied"));
  });
  const alert = page.locator(".dialog").filter({ hasText: warning });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(journal).toBeVisible();
  await journal.getByRole("button", { name: "Закрыть", exact: true }).click();
  const defend = page.getByRole("button", { name: "Защищаться", exact: true });
  await expect(defend).toBeEnabled({ timeout: 30000 });
  await defend.click();
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  await expect(journal).toContainText("защищается");
  await expect(page.getByText(warning, { exact: true })).toHaveCount(0);
});
