import { expect, test } from "@playwright/test";
import { copies, denySaveReads, keys, recruitAndBuild } from "./save-helpers.js";

for (const failingSlot of [0, 1]) {
  test(`дамп при отказе чтения копии ${failingSlot} содержит доступную копию без перезаписи`, async ({
    page,
  }) => {
    await recruitAndBuild(page);
    const before = await copies(page);
    await denySaveReads(page, failingSlot);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
    const downloaded = page.waitForEvent("download");
    await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
    const file = await downloaded;
    const { readFile } = await import("node:fs/promises");
    const dump = JSON.parse(await readFile(await file.path(), "utf8"));
    expect(dump.kind).toBe("homamru-dump");
    expect(dump.game).toBeNull();
    expect(dump.rawSaves).toHaveLength(2);
    expect(dump.rawSaves[failingSlot]).toBeNull();
    expect(dump.rawSaves[1 - failingSlot] === before[1 - failingSlot]).toBe(true);
    expect(await page.evaluate(() => window.testSaveWrites)).toEqual([]);
    await page.evaluate(() => {
      window.testSaveReadDenied = false;
    });
    expect(await copies(page)).toEqual(before);
  });
}

test("ошибка создания дампа при отказе чтения видна игроку", async ({ page }) => {
  await recruitAndBuild(page);
  const before = await copies(page);
  await denySaveReads(page, 0);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
  await page.evaluate(() => {
    window.testCreateObjectURL = URL.createObjectURL;
    URL.createObjectURL = () => {
      throw new Error("download blocked");
    };
  });
  await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  await expect(page.getByText("Не удалось сохранить дамп: download blocked")).toBeVisible();
  await expect(page.getByRole("button", { name: "Прочитать ещё раз", exact: true })).toBeVisible();
  await page.evaluate(() => {
    URL.createObjectURL = window.testCreateObjectURL;
  });
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  await downloaded;
  await expect(page.getByText("Не удалось сохранить дамп: download blocked")).toHaveCount(0);
  await page.evaluate(() => {
    window.testSaveReadDenied = false;
  });
  expect(await copies(page)).toEqual(before);
});

test("повторное чтение заменяет частичный дамп и не затирает повреждённые копии", async ({
  page,
}) => {
  await page.goto("", { waitUntil: "networkidle" });
  await page.evaluate(
    (names) => names.forEach((name, index) => localStorage.setItem(name, `broken ${index}`)),
    keys,
  );
  await denySaveReads(page, 0);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
  await expect(page.getByText("Сохранение повреждено. Продолжить партию нельзя.")).toHaveCount(0);
  await page.evaluate(() => {
    window.testSaveReadDenied = false;
  });
  await page.getByRole("button", { name: "Прочитать ещё раз", exact: true }).click();
  await expect(page.getByText("Сохранение повреждено. Продолжить партию нельзя.")).toBeVisible();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  const file = await downloaded;
  const { readFile } = await import("node:fs/promises");
  const dump = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(dump.rawSaves).toEqual(["broken 0", "broken 1"]);
  expect(await copies(page)).toEqual(["broken 0", "broken 1"]);
  expect(await page.evaluate(() => window.testSaveWrites)).toEqual([]);
});

// Подмена только границы Capacitor для отложенных ответов, не проверка Android-устройства.
async function delayNativeDumps(page) {
  await page.addInitScript(() => {
    window.pendingDumps = [];
    window.Capacitor = {
      PluginHeaders: [
        { name: "Filesystem", methods: [{ name: "writeFile", rtype: "promise" }] },
        { name: "Share", methods: [{ name: "share", rtype: "promise" }] },
      ],
      nativePromise(plugin, method) {
        if (plugin === "Filesystem" && method === "writeFile") {
          return new Promise((resolve, reject) => window.pendingDumps.push({ resolve, reject }));
        }
        if (plugin === "Share" && method === "share") return Promise.resolve();
        return Promise.reject(new Error(`unexpected ${plugin}.${method}`));
      },
    };
  });
}

for (const action of ["повторный экспорт", "повторное чтение", "новая игра"]) {
  test(`запоздавшая ошибка дампа не мешает: ${action}`, async ({ page }) => {
    await page.goto("", { waitUntil: "networkidle" });
    await page.evaluate(
      (names) => names.forEach((name) => localStorage.setItem(name, "broken")),
      keys,
    );
    await delayNativeDumps(page);
    await denySaveReads(page, 0);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
    await page.evaluate(() => {
      window.androidBridge = {};
    });
    await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.pendingDumps.length)).toBe(1);
    if (action === "повторный экспорт") {
      await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
      await expect.poll(() => page.evaluate(() => window.pendingDumps.length)).toBe(2);
      await page.evaluate(async () => {
        window.pendingDumps[1].resolve({ uri: "file://dump" });
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    } else if (action === "повторное чтение") {
      await page.evaluate(() => {
        window.testSaveReadDenied = false;
      });
      await page.getByRole("button", { name: "Прочитать ещё раз", exact: true }).click();
      await expect(
        page.getByText("Сохранение повреждено. Продолжить партию нельзя."),
      ).toBeVisible();
    } else {
      await page.getByRole("button", { name: "Новая игра", exact: true }).click();
      await expect(
        page.getByText("Начать новую игру? Текущая партия будет потеряна."),
      ).toBeVisible();
    }
    await page.evaluate(async () => {
      window.pendingDumps[0].reject(new Error("late failure"));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await expect(page.getByText("Не удалось сохранить дамп: late failure")).toHaveCount(0);
    if (action === "новая игра") {
      await expect(
        page.getByText("Начать новую игру? Текущая партия будет потеряна."),
      ).toBeVisible();
    }
  });
}

test("показывается отказ последнего экспорта, а повторное чтение убирает сообщение", async ({
  page,
}) => {
  await page.goto("", { waitUntil: "networkidle" });
  await page.evaluate(
    (names) => names.forEach((name) => localStorage.setItem(name, "broken")),
    keys,
  );
  await delayNativeDumps(page);
  await denySaveReads(page, 0);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
  await page.evaluate(() => {
    window.androidBridge = {};
  });
  await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  await page.getByRole("button", { name: "Сохранить дамп", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.pendingDumps.length)).toBe(2);
  await page.evaluate(() => window.pendingDumps[1].reject(new Error("new failure")));
  await expect(page.getByRole("alert")).toHaveText("Не удалось сохранить дамп: new failure");
  await page.evaluate(async () => {
    window.pendingDumps[0].reject(new Error("old failure"));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await expect(page.getByRole("alert")).toHaveText("Не удалось сохранить дамп: new failure");
  await page.getByRole("button", { name: "Прочитать ещё раз", exact: true }).click();
  await expect(page.getByText(/Сохранение есть, но прочитать его не удалось/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await page.evaluate(() => window.testSaveWrites)).toEqual([]);
});
