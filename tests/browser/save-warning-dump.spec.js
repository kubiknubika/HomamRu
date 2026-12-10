import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";
import { copies } from "./save-helpers.js";
import { installNativeStorage, nativeCopies } from "./native-storage-helpers.js";

const warning = "Не удалось записать сохранение. Игра продолжается без сохранения.";
const runCli = promisify(execFile);

test.use({ viewport: { width: 1280, height: 720 }, hasTouch: true });

test("при отказе записи в бою можно выгрузить незаписанную партию и повторить её в консоли", async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (window.denyGameSave && /^homamru-save-[01]\.txt$/.test(key))
        throw new Error("write denied");
      return original.call(this, key, value);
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
  for (const text of before) {
    const record = JSON.parse(text.slice(text.indexOf("\n") + 1));
    expect(record.commands.some((command) => command.type === "battleWait")).toBe(false);
  }
  await page.evaluate(() => {
    window.denyGameSave = true;
  });
  await wait.click();
  const dialog = page.locator(".dialog").filter({ hasText: warning });
  await expect(dialog).toBeVisible();
  expect(await copies(page)).toEqual(before);
  const exportButton = dialog.getByRole("button", { name: "Сохранить дамп", exact: true });
  await expect(exportButton).toBeVisible();
  await page.evaluate(() => {
    window.savedCreateObjectURL = URL.createObjectURL;
    URL.createObjectURL = () => {
      throw new Error("download denied");
    };
  });
  await exportButton.click();
  await expect(dialog).toContainText("Не удалось сохранить дамп: download denied");
  await expect(exportButton).toBeVisible();
  await page.evaluate(() => {
    URL.createObjectURL = window.savedCreateObjectURL;
  });
  const download = page.waitForEvent("download");
  await exportButton.click();
  const file = await download;
  const path = testInfo.outputPath("unsaved-battle-dump.json");
  await file.saveAs(path);
  const dump = JSON.parse(await readFile(path, "utf8"));
  expect(dump.game.commands.some((command) => command.type === "battleWait")).toBe(true);
  expect(dump.state.battle).not.toBeNull();
  expect(await copies(page)).toEqual(before);
  const { stdout } = await runCli(process.execPath, ["packages/cli/src/main.ts", path]);
  expect(stdout).toContain("Итог: дамп воспроизведён.");
  await expect(dialog).not.toContainText("Не удалось сохранить дамп:");
  await expect(dialog).toContainText(warning);
  await dialog.getByRole("button", { name: "Закрыть", exact: true }).click();
  await expect(page.getByRole("button", { name: "Журнал", exact: true })).toBeVisible();
});

test("отказ файловой записи: ошибка выгрузки, повтор и запоздалые ответы не скрывают предупреждение", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Город", exact: true })).toBeVisible();
  const before = await nativeCopies(page);
  await page.evaluate(() => sessionStorage.setItem("native-deny-write", "save-1.txt"));
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const recruit = page.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  const dialog = page.locator(".dialog").filter({ hasText: warning });
  await expect(dialog).toBeVisible();
  expect(await nativeCopies(page)).toEqual(before);
  const button = dialog.getByRole("button", { name: "Сохранить дамп", exact: true });
  await page.evaluate(() => sessionStorage.setItem("native-deny-cache", "yes"));
  await button.click();
  await expect(dialog).toContainText("Не удалось сохранить дамп: cache denied");
  await page.evaluate(() => {
    sessionStorage.removeItem("native-deny-cache");
    window.deferNativeDumpWrites = true;
  });
  await button.click();
  await button.click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeDumpWrites.length)).toBe(2);
  await expect(dialog).not.toContainText("Не удалось сохранить дамп:");
  const dumped = await page.evaluate(() => {
    const requests = window.nativeCalls.filter(
      (call) =>
        call.plugin === "Filesystem" &&
        call.method === "writeFile" &&
        call.options.directory === "CACHE",
    );
    return JSON.parse(requests.at(-1).options.data);
  });
  expect(dumped.game.commands.some((command) => command.type === "recruit")).toBe(true);
  await page.evaluate(() => window.pendingNativeDumpWrites[1].resolve());
  await expect
    .poll(() =>
      page.evaluate(() => window.nativeCalls.filter((call) => call.plugin === "Share").length),
    )
    .toBe(1);
  await page.evaluate(async () => {
    window.pendingNativeDumpWrites[0].reject(new Error("old error"));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(dialog).not.toContainText("old error");
  await expect(dialog).toContainText(warning);
  await button.click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeDumpWrites.length)).toBe(3);
  await dialog.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.evaluate(async () => {
    window.pendingNativeDumpWrites[2].reject(new Error("late error"));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(page.getByText("Не удалось сохранить дамп: late error")).toHaveCount(0);
  await expect(page.locator(".town")).toBeVisible();
  expect(await nativeCopies(page)).toEqual(before);
});

test("ошибка старой выгрузки из меню не заменяет предупреждение о новом отказе сохранения", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Меню", exact: true })).toBeVisible();
  await page.evaluate(() => {
    window.deferNativeDumpWrites = true;
  });
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.pendingNativeDumpWrites.length)).toBe(1);
  await page.evaluate(() => sessionStorage.setItem("native-deny-write", "save-1.txt"));
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const recruit = page.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  const dialog = page.locator(".dialog").filter({ hasText: warning });
  await expect(dialog).toBeVisible();
  await page.evaluate(async () => {
    window.pendingNativeDumpWrites[0].reject(new Error("old menu export"));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(page.getByText("Не удалось сохранить дамп: old menu export")).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Сохранить дамп", exact: true })).toBeVisible();
});
