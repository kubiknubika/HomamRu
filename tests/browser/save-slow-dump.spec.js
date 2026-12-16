import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { installNativeStorage, nativeCopies } from "./native-storage-helpers.js";

const runCli = promisify(execFile);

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

test("дамп из долгой записи содержит все принятые команды и воспроизводится консолью", async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Город", exact: true })).toBeVisible();
  await expect.poll(async () => (await nativeCopies(page))[0]).not.toBeNull();
  const saved = await nativeCopies(page);
  const firstCopy = saved[0];
  expect(firstCopy).not.toBeNull();
  const savedBody = JSON.parse(firstCopy.slice(firstCopy.indexOf("\n") + 1));
  const beforeRecruits = savedBody.commands.filter((command) => command.type === "recruit").length;
  await page.evaluate(() => {
    window.deferNativeSaveWrites = true;
    window.deferNativeDumpWrites = true;
  });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const recruit = page.locator(".town-recruit").first();
  const hire = async () => {
    await recruit.getByRole("button", { name: "Больше", exact: true }).click();
    await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  };
  await hire();
  await expect.poll(() => page.evaluate(() => window.pendingNativeSaveWrites.length)).toBe(1);
  await expect(page.getByRole("status").filter({ hasText: slow })).toBeVisible({ timeout: 15_000 });
  await hire();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19880");
  await page.getByRole("button", { name: "Подробнее о сохранении", exact: true }).click();
  const details = page.locator(".dialog").filter({ hasText: slow });
  await details.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeDumpWrites.length)).toBe(1);
  const text = await page.evaluate(() => {
    const writes = window.nativeCalls.filter(
      (call) =>
        call.plugin === "Filesystem" &&
        call.method === "writeFile" &&
        call.options.directory === "CACHE",
    );
    return writes.at(-1).options.data;
  });
  const dump = JSON.parse(text);
  const dumpedRecruits = dump.game.commands.filter((command) => command.type === "recruit").length;
  expect(dumpedRecruits).toBe(beforeRecruits + 2);
  expect(dump.state).not.toBeNull();
  expect(await nativeCopies(page)).toEqual(saved);
  const dumpPath = testInfo.outputPath("slow-save-dump.json");
  await writeFile(dumpPath, text, "utf8");
  const { stdout } = await runCli(process.execPath, ["packages/cli/src/main.ts", dumpPath]);
  expect(stdout).toContain("Итог: дамп воспроизведён.");
  await page.evaluate(() => {
    window.deferNativeDumpWrites = false;
    window.pendingNativeDumpWrites.shift().resolve();
  });
  await expect
    .poll(() =>
      page.evaluate(() => window.nativeCalls.filter((call) => call.plugin === "Share").length),
    )
    .toBe(1);
  await page.evaluate(() => {
    window.deferNativeSaveWrites = false;
    window.pendingNativeSaveWrites.shift().resolve();
  });
  await expect(page.getByRole("status").filter({ hasText: slow })).toHaveCount(0);
});
