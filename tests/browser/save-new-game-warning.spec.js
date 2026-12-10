import { expect, test } from "@playwright/test";
import { copies, denySaveReads, keys, recruitAndBuild } from "./save-helpers.js";
import { installNativeStorage, nativeCopies } from "./native-storage-helpers.js";

test("повторное подтверждение новой игры при непрерывном отказе снова предупреждает о старой партии", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await recruitAndBuild(page);
  const before = await copies(page);
  await denySaveReads(page, -1);
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate((key) => {
    window.testSaveWriteDenied = key;
  }, keys[0]);
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  const warning = page
    .locator(".dialog")
    .filter({ hasText: /После перезапуска может вернуться старая партия/ });
  await expect(warning).toBeVisible();
  await warning.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await expect(warning).toBeVisible();
  await page.evaluate(() => {
    window.testSaveReadDenied = false;
  });
  expect(await copies(page)).toEqual(before);
  await warning.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const recruit = page.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19940");
  await expect(warning).toHaveCount(0);
  expect(await copies(page)).toEqual(before);
});

test("для прочитанного сохранения новая игра также предупреждает повторно при отказе", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.addInitScript((names) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (names.includes(key) && window.rejectSaveWrites) throw new Error("write denied");
      return write.call(this, key, value);
    };
  }, keys);
  await recruitAndBuild(page);
  const before = await copies(page);
  await page.evaluate(() => {
    window.rejectSaveWrites = true;
  });
  const recruit = page.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  const warning = page
    .locator(".dialog")
    .filter({ hasText: "Не удалось записать сохранение. Игра продолжается без сохранения." });
  await expect(warning).toBeVisible();
  await warning.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.locator(".town-close").click();
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await expect(warning).toBeVisible();
  expect(await copies(page)).toEqual(before);
  await warning.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.evaluate(() => {
    window.rejectSaveWrites = false;
  });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const next = page.locator(".town-recruit").first();
  await next.getByRole("button", { name: "Больше", exact: true }).click();
  await next.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect.poll(() => copies(page)).not.toEqual(before);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19940");
});

test("имитированный файловый мост: повторное подтверждение не скрывает незавершённую замену", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const town = page.locator(".town");
  const firstRecruit = town.locator(".town-recruit").first();
  await firstRecruit.getByRole("button", { name: "Больше", exact: true }).click();
  await firstRecruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect(town.locator(".town-top .hud-resource-gold")).toContainText("19940");
  await expect.poll(async () => (await nativeCopies(page)).filter(Boolean).length).toBe(2);
  const before = await nativeCopies(page);
  await page.evaluate(() => sessionStorage.setItem("native-deny-read", "save-0.txt"));
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate(() => sessionStorage.setItem("native-deny-write", "save-0.txt"));
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  const warning = page
    .locator(".dialog")
    .filter({ hasText: /После перезапуска может вернуться старая партия/ });
  await expect(warning).toBeVisible();
  await warning.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await expect(warning).toBeVisible();
  expect(await nativeCopies(page)).toEqual(before);
  await warning.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.evaluate(() => {
    sessionStorage.removeItem("native-deny-write");
    sessionStorage.removeItem("native-deny-read");
  });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const recruit = page.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect.poll(async () => (await nativeCopies(page))[1]).not.toEqual(before[1]);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19940");
});
