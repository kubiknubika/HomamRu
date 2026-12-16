import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { copies, keys } from "./save-helpers.js";
import { installNativeStorage, nativeCopies, nativeSaveWrites } from "./native-storage-helpers.js";

const warning = "Не удалось записать сохранение. Игра продолжается без сохранения.";

test("новый отказ записи после восстановления снова предупреждает, но непрерывный отказ не спамит", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.addInitScript((names) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (names.includes(key) && window.rejectSaveWrites) {
        window.failedSaveWrites = (window.failedSaveWrites ?? 0) + 1;
        throw new Error("write denied");
      }
      return write.call(this, key, value);
    };
  }, keys);
  await page.goto("", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const town = page.locator(".town");
  const gold = town.locator(".town-top .hud-resource-gold");
  const recruit = town.locator(".town-recruit").first();
  const hire = async () => {
    await recruit.getByRole("button", { name: "Больше", exact: true }).click();
    await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  };
  await page.evaluate(() => {
    window.rejectSaveWrites = true;
  });
  await hire();
  const alert = page.locator(".dialog").filter({ hasText: warning });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Закрыть", exact: true }).click();
  await hire();
  await expect(gold).toContainText("19880");
  await expect.poll(() => page.evaluate(() => window.failedSaveWrites)).toBe(2);
  await expect(alert).toHaveCount(0);
  await page.evaluate(() => {
    window.rejectSaveWrites = false;
  });
  const market = town
    .locator(".town-row")
    .filter({ has: page.locator("b").getByText("Рынок", { exact: true }) });
  await market.getByRole("button", { name: "Построить", exact: true }).click();
  await expect(gold).toContainText("19380");
  await expect.poll(async () => (await copies(page)).filter(Boolean).length).toBe(2);
  const saved = await copies(page);
  await page.evaluate(() => {
    window.rejectSaveWrites = true;
  });
  await hire();
  await expect.poll(() => page.evaluate(() => window.failedSaveWrites)).toBe(3);
  await expect(alert).toBeVisible();
  expect(await copies(page)).toEqual(saved);
  const download = page.waitForEvent("download");
  await alert.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  const file = await download;
  const dump = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(dump.state.players[0].resources.gold).toBe(19320);
  await alert.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19380");
});

test("повторное предупреждение работает и через имитированный файловый мост", async ({ page }) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect.poll(async () => (await nativeCopies(page))[0]).not.toBeNull();
  await page.evaluate(() => sessionStorage.setItem("native-deny-write", "save-1.txt"));
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const town = page.locator(".town");
  const gold = town.locator(".town-top .hud-resource-gold");
  const recruit = town.locator(".town-recruit").first();
  const hire = async () => {
    await recruit.getByRole("button", { name: "Больше", exact: true }).click();
    await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  };
  await hire();
  const alert = page.locator(".dialog").filter({ hasText: warning });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Закрыть", exact: true }).click();
  await hire();
  await expect(gold).toContainText("19880");
  await expect.poll(async () => (await nativeSaveWrites(page)).length).toBe(3);
  await expect(alert).toHaveCount(0);
  await page.evaluate(() => sessionStorage.removeItem("native-deny-write"));
  const market = town
    .locator(".town-row")
    .filter({ has: page.locator("b").getByText("Рынок", { exact: true }) });
  await market.getByRole("button", { name: "Построить", exact: true }).click();
  await expect(gold).toContainText("19380");
  await expect.poll(async () => (await nativeCopies(page))[1]).not.toBeNull();
  const saved = await nativeCopies(page);
  await page.evaluate(() => sessionStorage.setItem("native-deny-write", "save-0.txt"));
  await hire();
  await expect.poll(async () => (await nativeSaveWrites(page)).length).toBe(5);
  await expect(alert).toBeVisible();
  expect(await nativeCopies(page)).toEqual(saved);
  await alert.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() => window.nativeCalls.filter((call) => call.plugin === "Share").length),
    )
    .toBe(1);
  const dump = await page.evaluate(() =>
    JSON.parse(
      window.nativeCalls.find(
        (call) =>
          call.plugin === "Filesystem" &&
          call.method === "writeFile" &&
          call.options.directory === "CACHE",
      ).options.data,
    ),
  );
  expect(dump.state.players[0].resources.gold).toBe(19320);
  await alert.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.evaluate(() => sessionStorage.removeItem("native-deny-write"));
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19380");
});
