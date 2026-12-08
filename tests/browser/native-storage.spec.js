import { expect, test } from "@playwright/test";
import {
  fileNames,
  installNativeStorage,
  nativeCopies,
  nativeSaveWrites,
} from "./native-storage-helpers.js";

async function seedGame(page) {
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const town = page.locator(".town");
  const recruit = town.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect(town.locator(".town-top .hud-resource-gold")).toContainText("19940");
  const market = town
    .locator(".town-row")
    .filter({ has: page.locator("b").getByText("Рынок", { exact: true }) });
  await market.getByRole("button", { name: "Построить", exact: true }).click();
  await expect(town.locator(".town-top .hud-resource-gold")).toContainText("19440");
  await expect
    .poll(async () => (await nativeCopies(page)).filter((value) => value !== null).length)
    .toBe(2);
  await expect.poll(async () => (await nativeSaveWrites(page)).length).toBeGreaterThanOrEqual(3);
}

async function continueWithMarket(page) {
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19440");
  await expect(
    page
      .getByRole("navigation", { name: "Разделы города" })
      .getByRole("button", { name: "Рынок", exact: true }),
  ).toBeVisible();
}

test("файловое хранилище: настоящие действия и продолжение после перезапуска", async ({ page }) => {
  await seedGame(page);
  const before = await nativeCopies(page);
  const writes = await nativeSaveWrites(page);
  expect(writes.map((call) => call.options.path)).toEqual([
    "save-0.txt",
    "save-1.txt",
    "save-0.txt",
  ]);
  for (const call of writes) {
    expect(call.options.directory).toBe("DATA");
    expect(call.options.encoding).toBe("utf8");
  }
  expect(
    await page.evaluate(() => [
      localStorage.getItem("homamru-save-0.txt"),
      localStorage.getItem("homamru-save-1.txt"),
    ]),
  ).toEqual([null, null]);
  await page.reload({ waitUntil: "networkidle" });
  await continueWithMarket(page);
  expect(await nativeCopies(page)).toEqual(before);
  expect(await nativeSaveWrites(page)).toEqual([]);
  const reads = await page.evaluate(() =>
    window.nativeCalls.filter((call) => call.plugin === "Filesystem" && call.method === "readFile"),
  );
  expect(reads.map((call) => call.options.path)).toEqual(fileNames);
  for (const call of reads)
    expect(call.options).toMatchObject({ directory: "DATA", encoding: "utf8" });
});

for (const mode of ["empty", "fail"]) {
  test(`файлы не перезаписываются, если список папки ${mode}`, async ({ page }) => {
    await seedGame(page);
    const before = await nativeCopies(page);
    await page.evaluate((value) => sessionStorage.setItem("native-list", value), mode);
    await page.reload({ waitUntil: "networkidle" });
    await continueWithMarket(page);
    expect(await nativeCopies(page)).toEqual(before);
    expect(await nativeSaveWrites(page)).toEqual([]);
    expect(
      await page.evaluate(() => window.nativeCalls.filter((call) => call.method === "readdir")),
    ).toEqual([]);
  });
}

for (const slot of [0, 1]) {
  for (const fault of ["native-deny-read", "native-bad-data"]) {
    test(`файловый отказ ${fault}, слот ${slot}: нет перезаписи, повтор чтения`, async ({
      page,
    }) => {
      await seedGame(page);
      const before = await nativeCopies(page);
      await page.evaluate(({ key, name }) => sessionStorage.setItem(key, name), {
        key: fault,
        name: fileNames[slot],
      });
      await page.reload({ waitUntil: "networkidle" });
      await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
      expect(await nativeCopies(page)).toEqual(before);
      expect(await nativeSaveWrites(page)).toEqual([]);
      await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
      await expect
        .poll(() =>
          page.evaluate(() => window.nativeCalls.filter((call) => call.plugin === "Share").length),
        )
        .toBe(1);
      const dumped = await page.evaluate(
        () =>
          window.nativeCalls.find(
            (call) =>
              call.plugin === "Filesystem" &&
              call.method === "writeFile" &&
              call.options.directory === "CACHE",
          ).options.data,
      );
      const dump = JSON.parse(dumped);
      expect(dump.rawSaves[slot]).toBeNull();
      expect(dump.rawSaves[1 - slot]).toBe(before[1 - slot]);
      await page.evaluate((key) => sessionStorage.removeItem(key), fault);
      await page.getByRole("button", { name: "Прочитать ещё раз", exact: true }).click();
      await continueWithMarket(page);
      expect(await nativeCopies(page)).toEqual(before);
      expect(await nativeSaveWrites(page)).toEqual([]);
    });
  }
}

test("первый запуск принимает только подтверждённое отсутствие файлов", async ({ page }) => {
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Город", exact: true })).toBeVisible();
  await expect.poll(async () => (await nativeSaveWrites(page)).length).toBe(1);
  const reads = await page.evaluate(() =>
    window.nativeCalls.filter((call) => call.plugin === "Filesystem" && call.method === "readFile"),
  );
  expect(reads.map((call) => call.options.path)).toEqual(fileNames);
  expect((await nativeCopies(page))[0]).not.toBeNull();
});

test("сообщение file not found с неизвестным кодом не означает отсутствие сохранения", async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem("native-unknown-read", "save-0.txt"));
  await installNativeStorage(page);
  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
  expect(await nativeSaveWrites(page)).toEqual([]);
  expect(await nativeCopies(page)).toEqual([null, null]);
  const reads = await page.evaluate(() =>
    window.nativeCalls.filter((call) => call.plugin === "Filesystem" && call.method === "readFile"),
  );
  expect(reads.map((call) => call.options.path)).toEqual(fileNames);
});

test("после отказа файлового чтения незавершённая замена повторяется при следующей команде", async ({
  page,
}) => {
  await seedGame(page);
  const before = await nativeCopies(page);
  await page.evaluate(() => {
    sessionStorage.setItem("native-deny-read", "save-0.txt");
    sessionStorage.setItem("native-deny-write", "save-1.txt");
  });
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
  await page.getByRole("button", { name: "Новая игра", exact: true }).click();
  expect(await nativeCopies(page)).toEqual(before);
  expect(await nativeSaveWrites(page)).toEqual([]);
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await expect(
    page.getByText("Не удалось записать сохранение. Игра продолжается без сохранения."),
  ).toBeVisible();
  const partial = await nativeCopies(page);
  expect(partial[0]).not.toEqual(before[0]);
  expect(partial[1]).toEqual(before[1]);
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.evaluate(() => {
    sessionStorage.removeItem("native-deny-read");
    sessionStorage.removeItem("native-deny-write");
  });
  await page.getByRole("button", { name: "Город", exact: true }).click();
  const town = page.locator(".town");
  const recruit = town.locator(".town-recruit").first();
  await recruit.getByRole("button", { name: "Больше", exact: true }).click();
  await recruit.getByRole("button", { name: "Нанять", exact: true }).click();
  await expect(town.locator(".town-top .hud-resource-gold")).toContainText("19940");
  await expect.poll(async () => (await nativeCopies(page))[1]).not.toEqual(before[1]);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await page.getByRole("button", { name: "Город", exact: true }).click();
  await expect(page.locator(".town-top .hud-resource-gold")).toContainText("19940");
  await expect(
    page
      .getByRole("navigation", { name: "Разделы города" })
      .getByRole("button", { name: "Рынок", exact: true }),
  ).toHaveCount(0);
});
