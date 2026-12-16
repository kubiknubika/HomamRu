import { expect, test } from "@playwright/test";
import { installNativeStorage, nativeCopies, nativeSaveWrites } from "./native-storage-helpers.js";

const slowText = /Сохранение долго не завершается/;

test("долгая очередь видна в городе, не запускает параллельную запись и исчезает после восстановления", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect.poll(async () => (await nativeCopies(page))[0]).not.toBeNull();
  const before = await nativeCopies(page);
  await page.evaluate(() => {
    window.deferNativeSaveWrites = true;
  });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const recruit = page.locator(".town-recruit").first();
  const hire = async () => {
    await recruit.getByRole("button", { name: "Больше", exact: true }).click();
    await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  };
  await hire();
  await expect.poll(() => page.evaluate(() => window.pendingNativeSaveWrites.length)).toBe(1);
  await expect(page.getByRole("status").filter({ hasText: slowText })).toBeVisible({
    timeout: 15000,
  });
  await hire();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19880");
  expect(await nativeCopies(page)).toEqual(before);
  expect(await nativeSaveWrites(page)).toHaveLength(2);
  await page.evaluate(() => window.pendingNativeSaveWrites.shift().resolve());
  await expect.poll(async () => (await nativeSaveWrites(page)).length).toBe(3);
  await expect(page.getByRole("status").filter({ hasText: slowText })).toBeVisible();
  await page.evaluate(() => window.pendingNativeSaveWrites.shift().resolve());
  await expect(page.getByRole("status").filter({ hasText: slowText })).toHaveCount(0);
  await expect.poll(async () => (await nativeCopies(page))[0]).not.toEqual(before[0]);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19880");
});

test("долгое сохранение видно в бою, а его поздний отказ не скрывает настоящее предупреждение", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("", { waitUntil: "networkidle" });
  await expect.poll(async () => (await nativeCopies(page))[0]).not.toBeNull();
  await expect(page.getByText(/К\/с [1-9]/)).toBeVisible({ timeout: 30000 });
  const canvas = page.locator("canvas");
  await canvas.click({ position: { x: 432, y: 260 } });
  await canvas.click({ position: { x: 432, y: 260 } });
  const wait = page.getByRole("button", { name: "Ждать", exact: true });
  await expect(wait).toBeEnabled({ timeout: 30000 });
  await page.evaluate(() => {
    window.deferNativeSaveWrites = true;
  });
  await wait.click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeSaveWrites.length)).toBe(1);
  await page.setViewportSize({ width: 480, height: 320 });
  const status = page.getByRole("status").filter({ hasText: slowText });
  await expect(status).toBeVisible({ timeout: 15000 });
  const box = await status.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(480);
  expect(box.y + box.height).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  const journal = page.locator(".dialog").filter({ hasText: "Журнал боя" });
  await expect(journal).toBeVisible();
  await page.evaluate(() =>
    window.pendingNativeSaveWrites.shift().reject(new Error("поздний отказ")),
  );
  const alert = page
    .locator(".dialog")
    .filter({ hasText: "Не удалось записать сохранение. Игра продолжается без сохранения." });
  await expect(alert).toBeVisible();
  // Бой поставил следующую команду в очередь; ожидание ещё не закончилось.
  await expect.poll(() => page.evaluate(() => window.pendingNativeSaveWrites.length)).toBe(1);
  await expect(status).toBeVisible();
  await page.evaluate(() => {
    window.deferNativeSaveWrites = false;
    window.pendingNativeSaveWrites.shift().resolve();
  });
  await expect(status).toHaveCount(0);
  await alert.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(journal).toBeVisible();
});

test("возвращение в игру немедленно показывает риск, если фоновый таймер задержался", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect.poll(async () => (await nativeCopies(page))[0]).not.toBeNull();
  await page.evaluate(() => {
    const set = window.setTimeout.bind(window);
    const clear = window.clearTimeout.bind(window);
    window.holdSaveSlowTimer = false;
    window.delayedSaveSlowTimer = null;
    window.setTimeout = (callback, delay, ...args) => {
      if (window.holdSaveSlowTimer && delay === 10_000) {
        window.delayedSaveSlowTimer = { callback, args };
        return 2_147_483_000;
      }
      return set(callback, delay, ...args);
    };
    window.clearTimeout = (id) => {
      if (id === 2_147_483_000) {
        window.delayedSaveSlowTimer = null;
        return;
      }
      clear(id);
    };
  });
  await page.evaluate(() => {
    window.deferNativeSaveWrites = true;
    window.holdSaveSlowTimer = true;
  });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const recruit = page.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeSaveWrites.length)).toBe(1);
  const startedAt = await page.evaluate(() => Date.now());
  await expect.poll(() => page.evaluate(() => window.delayedSaveSlowTimer !== null)).toBe(true);
  await expect
    .poll(() => page.evaluate((start) => Date.now() - start, startedAt), { timeout: 15_000 })
    .toBeGreaterThanOrEqual(10_000);
  const status = page.getByRole("status").filter({ hasText: /Сохранение долго не завершается/ });
  await expect(status).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(status).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(status).toBeVisible();
  await page.evaluate(() => {
    window.deferNativeSaveWrites = false;
    window.pendingNativeSaveWrites.shift().resolve();
  });
  await expect(status).toHaveCount(0);
});
