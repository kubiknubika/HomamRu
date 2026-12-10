import { expect, test } from "@playwright/test";
import { installNativeStorage, nativeCopies, nativeSaveWrites } from "./native-storage-helpers.js";

const warning = "Не удалось записать сохранение. Игра продолжается без сохранения.";

test("отложенный отказ старой партии не предупреждает, если новая успешно сохранена", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect.poll(async () => (await nativeCopies(page))[0]).not.toBeNull();
  await page.evaluate(() => {
    window.deferNativeSaveWrites = true;
  });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const recruit = page.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeSaveWrites.length)).toBe(1);
  await page.locator(".town-close").click();
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await page.evaluate(() =>
    window.pendingNativeSaveWrites.shift().reject(new Error("старый отказ")),
  );
  await expect.poll(async () => (await nativeSaveWrites(page)).length).toBe(3);
  await expect.poll(() => page.evaluate(() => window.pendingNativeSaveWrites.length)).toBe(1);
  const last = (await nativeSaveWrites(page)).at(-1);
  expect(JSON.parse(last.options.data.split("\n")[1]).state.players[0].resources.gold).toBe(20000);
  await expect(page.getByText(warning, { exact: true })).toHaveCount(0);
  await page.evaluate(() => window.pendingNativeSaveWrites.shift().resolve());
  await expect.poll(async () => (await nativeCopies(page))[1]).not.toBeNull();
  await expect(page.getByText(warning, { exact: true })).toHaveCount(0);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("20000");
});

test("отказ новой партии после запоздалого отказа предыдущей по-прежнему предупреждает об опасности", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect.poll(async () => (await nativeCopies(page))[0]).not.toBeNull();
  await page.evaluate(() => sessionStorage.setItem("native-deny-read", "save-0.txt"));
  await page.reload({ waitUntil: "networkidle" });
  const before = await nativeCopies(page);
  await page.evaluate(() => {
    window.deferNativeSaveWrites = true;
  });
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeSaveWrites.length)).toBe(1);
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await page.evaluate(() =>
    window.pendingNativeSaveWrites.shift().reject(new Error("старый отказ")),
  );
  await expect.poll(async () => (await nativeSaveWrites(page)).length).toBe(2);
  const alert = page
    .locator(".dialog")
    .filter({ hasText: /После перезапуска может вернуться старая партия/ });
  await expect(alert).toHaveCount(0);
  await page.evaluate(() =>
    window.pendingNativeSaveWrites.shift().reject(new Error("новый отказ")),
  );
  await expect(alert).toBeVisible();
  expect(await nativeCopies(page)).toEqual(before);
  await alert.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.evaluate(() => {
    window.deferNativeSaveWrites = false;
    sessionStorage.removeItem("native-deny-read");
  });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const recruit = page.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect.poll(async () => (await nativeCopies(page))[1]).not.toBeNull();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19940");
});
