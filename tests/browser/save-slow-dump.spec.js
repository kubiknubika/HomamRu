import { expect, test } from "@playwright/test";
import { installNativeStorage, nativeCopies } from "./native-storage-helpers.js";

const slow = /Сохранение долго не завершается/;
const done = "Очередь сохранения больше не ожидает записи.";

async function stalledBattle(page) {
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
  const saved = await nativeCopies(page);
  await page.evaluate(() => {
    window.deferNativeSaveWrites = true;
    window.deferNativeDumpWrites = true;
  });
  await wait.click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeSaveWrites.length)).toBe(1);
  await expect(page.getByRole("status").filter({ hasText: slow })).toBeVisible({ timeout: 15000 });
  return saved;
}

test("дамп боя доступен при зависшей записи, а ошибка выгрузки не теряется после восстановления", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const saved = await stalledBattle(page);
  await page.setViewportSize({ width: 480, height: 320 });
  const bannerBox = await page.locator(".save-slow").boundingBox();
  expect(bannerBox).not.toBeNull();
  expect(bannerBox.x).toBeGreaterThanOrEqual(0);
  expect(bannerBox.x + bannerBox.width).toBeLessThanOrEqual(480);
  expect(bannerBox.y + bannerBox.height).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Настройки игры", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Настройки игры" });
  await expect(settings).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Подробнее о сохранении", exact: true }),
  ).toHaveCount(0);
  await settings.getByRole("button", { name: "Готово", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: slow })).toBeVisible();
  await page.getByRole("button", { name: "Подробнее о сохранении", exact: true }).click();
  const details = page.locator(".dialog").filter({ hasText: slow });
  await expect(details).toBeVisible();
  await details.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeDumpWrites.length)).toBe(1);
  const dumped = await page.evaluate(() => {
    const writes = window.nativeCalls.filter(
      (call) =>
        call.plugin === "Filesystem" &&
        call.method === "writeFile" &&
        call.options.directory === "CACHE",
    );
    return JSON.parse(writes.at(-1).options.data);
  });
  expect(dumped.game.commands.some((command) => command.type === "battleWait")).toBe(true);
  expect(dumped.state.battle).not.toBeNull();
  expect(await nativeCopies(page)).toEqual(saved);
  await page.evaluate(() => {
    window.deferNativeSaveWrites = false;
    window.pendingNativeSaveWrites.shift().resolve();
  });
  const dialog = page.locator(".dialog").filter({ hasText: done });
  await expect(dialog).toBeVisible();
  await page.evaluate(() =>
    window.pendingNativeDumpWrites.shift().reject(new Error("cache delayed error")),
  );
  await expect(dialog).toContainText("Не удалось сохранить дамп: cache delayed error");
  await page.evaluate(() => {
    window.deferNativeDumpWrites = false;
  });
  await dialog.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() => window.nativeCalls.filter((call) => call.plugin === "Share").length),
    )
    .toBe(1);
  await expect(dialog).not.toContainText("Не удалось сохранить дамп:");
  await dialog.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(page.getByRole("button", { name: "Журнал", exact: true })).toBeVisible();
});

test("поздняя ошибка записи заменяет детали ожидания; старый сбой дампа её не скрывает", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await stalledBattle(page);
  await page.getByRole("button", { name: "Журнал", exact: true }).click();
  const journal = page.locator(".dialog").filter({ hasText: "Журнал боя" });
  await expect(journal).toBeVisible();
  await page.getByRole("button", { name: "Подробнее о сохранении", exact: true }).click();
  const details = page.locator(".dialog").filter({ hasText: slow });
  await expect(details).toBeVisible();
  await details.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(journal).toBeVisible();
  await page.getByRole("button", { name: "Подробнее о сохранении", exact: true }).click();
  await details.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeDumpWrites.length)).toBe(1);
  await page.evaluate(() => {
    window.deferNativeSaveWrites = false;
    window.pendingNativeSaveWrites.shift().reject(new Error("save denied"));
  });
  const warning = page
    .locator(".dialog")
    .filter({ hasText: "Не удалось записать сохранение. Игра продолжается без сохранения." });
  await expect(warning).toBeVisible();
  await page.evaluate(async () => {
    window.pendingNativeDumpWrites.shift().reject(new Error("old dump failure"));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(warning).toBeVisible();
  await expect(warning).not.toContainText("old dump failure");
  await expect(warning.getByRole("button", { name: "Сохранить дамп", exact: true })).toBeVisible();
  await warning.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(page.getByRole("button", { name: "Журнал", exact: true })).toBeVisible();
});
